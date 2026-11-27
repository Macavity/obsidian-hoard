import type { Plugin } from "obsidian";
import { parseYaml, stringifyYaml } from "obsidian";
import { showBaseFilterMissing, showLoadFailed, showNewerLocalData, showSkillsInstalled, showStorageNotice } from "../notices";
import { createSkillInstall } from "../../modules/agent-skills/ui/createSkillInstall";
import type { AgentActions } from "../../modules/settings/ui/agentRows";
import { defaultSettings } from "../../modules/settings/domain/defaults";
import { LocalStore } from "../../shared/storage/LocalStore";
import { storedSeasonFolds } from "./seasonFolds";
import type { MaintenanceActions } from "../../modules/settings/ui/maintenanceRows";
import type { SourcesActions } from "../../modules/settings/ui/sourceRows";
import { refreshAllAction } from "./refreshAllAction";
import { rewriteAllAction } from "./rewriteAllAction";
import { type SettingsWiring, agentActions, lazyAgentActions, lazyMaintenanceActions, lazySourcesActions, registerSettingsTab, startSettings } from "./settings";
import { wireSources } from "./sources";
import { ListStateStore } from "../../modules/watchlist/services/ListStateStore";
import { type WatchlistWiring, createTabSearch, listCredits, registerWatchlistView, tabBulk, watchlistOpeners, wireWatchlist } from "./watchlist";

/** What the composition hands back to the lifecycle shell. */
export interface Composition {
    /** Stops background source work, then writes pending episode edits and pending settings saves; call from `onunload`. */
    unload(): Promise<void>;
}

interface Started {
    settings: SettingsWiring;
    watchlist: WatchlistWiring;
    /** Ends background fetches and a running "Refresh all titles". */
    stopSources(): void;
}

/** Reads the notes; a failure is logged and shown once, and the view stays usable with what was read. */
function startReading(watchlist: WatchlistWiring): void {
    try {
        watchlist.reader.start();
    } catch (error) {
        console.error("[Hoard] could not load the notes", error);
        showLoadFailed();
    }
}

/**
 * After a failed start the view, its ribbon entry and its command still exist: an empty watchlist on the default
 * settings, whose "+" and "Add title" repeat the notice, instead of a command that leads nowhere.
 */
function registerEmptyView(plugin: Plugin): void {
    const settings = defaultSettings();
    const entries = { list: () => [], get: () => undefined, onChange: () => () => undefined };
    const none = (): undefined => undefined;
    const openers = { openDetail: none, toggleFavorite: none, openEdit: none, openAdd: showLoadFailed, openSearchHelp: none, openShelfCustomize: none };
    const sources = { queueCover: none, refresh: () => Promise.resolve("noid" as const) };
    // nothing to keep: the list state lives in memory only
    const state = new ListStateStore({ get: none, set: () => Promise.resolve() });
    const credits = { of: () => ({ director: [], cast: [], studio: [] }), onChange: () => none };
    const nothingDone = (): Promise<{ done: number; failed: number; failedIds: string[] }> => Promise.resolve({ done: 0, failed: 0, failedIds: [] });
    const bulk = { confirmDelete: () => Promise.resolve(false), remove: nothingDone, setStatus: nothingDone };
    try {
        registerWatchlistView(plugin, entries, { get: () => settings, onChange: () => none }, openers, sources, { state, credits, bulk, search: createTabSearch() });
    } catch (error) {
        console.error("[Hoard] could not register the view", error);
    }
}

/**
 * Settings first (they own the root folder), then the watchlist on their layout. A failure is logged and shown
 * once, and leaves an empty view.
 */
async function start(plugin: Plugin): Promise<Started | null> {
    let wiredSources: SourcesActions | undefined;
    let wiredMaintenance: MaintenanceActions | undefined;
    let wiredAgents: AgentActions | undefined;
    try {
        const yaml = { parse: parseYaml, stringify: stringifyYaml };
        const settings = await startSettings(plugin.app.vault, yaml, (ref) => plugin.registerEvent(ref), showStorageNotice);
        // registered at once: a failure in the wiring after this must not leave the user without a settings tab
        registerSettingsTab(plugin, settings, lazySourcesActions(() => wiredSources), lazyMaintenanceActions(() => wiredMaintenance), lazyAgentActions(() => wiredAgents));
        if (settings.filterMissing) showBaseFilterMissing(settings.layout().basePath);
        const local = new LocalStore(plugin);
        await local.load();
        if (!local.isWritable) showNewerLocalData();
        const watchlist = wireWatchlist(plugin, settings, showStorageNotice);
        const sources = wireSources(plugin, { local, watchlist, endpoint: () => settings.settings.get().tenraiEndpoint });
        const refreshAll = refreshAllAction(plugin.app, watchlist.reader, sources.refresh, sources.cache);
        wiredSources = { ...sources.actions, refreshAll: () => refreshAll.start() };
        const rewriteAll = rewriteAllAction(plugin.app, watchlist.reader, watchlist.writer);
        wiredMaintenance = { rewriteAll: () => rewriteAll.start() };
        const skills = createSkillInstall({ app: plugin.app, store: local, version: plugin.manifest.version, onInstalled: showSkillsInstalled });
        wiredAgents = agentActions(skills);
        const search = createTabSearch();
        const folds = storedSeasonFolds(local);
        const openers = watchlistOpeners(plugin.app, watchlist, settings.settings, settings.layout, folds, sources, search);
        const list = { state: new ListStateStore(local), credits: listCredits(sources), bulk: tabBulk(plugin.app, watchlist, folds), search };
        registerWatchlistView(plugin, watchlist.reader, settings.settings, openers, sources.refresh, list);
        startReading(watchlist);
        sources.refresh.fillMissingSeasons();
        const stopSources = (): void => {
            sources.stop();
            refreshAll.stop();
            rewriteAll.stop();
            skills.stop();
        };
        return { settings, watchlist, stopSources };
    } catch (error) {
        console.error("[Hoard] could not load the notes", error);
        showLoadFailed();
        registerEmptyView(plugin);
        return null;
    }
}

/**
 * The single composition file: builds the object graph and registers features on the plugin.
 * Everything that reads the vault starts once the workspace layout is ready, so the vault index is complete.
 */
export function compose(plugin: Plugin): Composition {
    let started: Promise<Started | null> = Promise.resolve(null);
    plugin.app.workspace.onLayoutReady(() => {
        started = start(plugin);
    });
    return {
        unload: async () => {
            const parts = await started;
            if (!parts) return;
            parts.stopSources();
            await parts.watchlist.writer.flush();
            await parts.settings.unload();
        },
    };
}
