import type { Plugin } from "obsidian";
import { Platform, parseYaml, stringifyYaml } from "obsidian";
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
import { WATCH_LIST_STATE } from "../../modules/watchlist/domain/listState";
import { COMIC_LIST_STATE } from "../../modules/comics/domain/listConfig";
import type { ReadonlySettings, SettingsRead } from "../../modules/settings/exports";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import type { App } from "obsidian";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsWiring, comicsAddProvider, comicsBulkOwner, comicsOpeners, comicsViewTab, wireComics } from "./comics";
import { type ComicSourcesWiring, testComicVine, wireComicSources } from "./comicSources";
import type { SourcesWiring } from "./sources";
import { addDialog, kindOfTab } from "./addDialog";
import { registerHoardView } from "./hoardView";
import { openNote } from "./owners";
import { openTabId } from "../HoardView";
import {
    type WatchlistWiring,
    createTabSearch,
    listCredits,
    tabBulk,
    watchlistAddProvider,
    watchlistBulkOwner,
    watchlistOpeners,
    watchlistViewTab,
    wireWatchlist,
} from "./watchlist";

/** What the composition hands back to the lifecycle shell. */
export interface Composition {
    /** Stops background source work, then writes the owners' pending edits and pending settings saves; call from `onunload`. */
    unload(): Promise<void>;
}

interface Started {
    settings: SettingsWiring;
    watchlist: WatchlistWiring;
    /** Null when the comics could not be wired; the watchlist stays usable. */
    comics: ComicsWiring | null;
    /** Ends background fetches and a running "Refresh all titles". */
    stopSources(): void;
}

/** Reads the notes of every owner; each failure is logged, one notice says so, and the view stays usable with what was read. */
function startReading(readers: readonly { start(): void }[]): void {
    let failed = false;
    for (const reader of readers) {
        try {
            reader.start();
        } catch (error) {
            console.error("[Hoard] could not load the notes", error);
            failed = true;
        }
    }
    if (failed) showLoadFailed();
}

/**
 * Asks for missing seasons now and, while the vault is still being indexed, after each batch the index delivers. A
 * vault opened for the first time has the layout ready before its notes are read, so the first pass sees only some of
 * them. Asking again costs nothing: a series already asked for is not due.
 */
function fillSeasonsAtStart(plugin: Plugin, fill: () => void): void {
    const { vault, metadataCache } = plugin.app;
    /** A vault that cannot be read has nothing more to deliver; the readers have reported it. */
    const indexed = (): boolean => {
        try {
            return vault.getMarkdownFiles().every((file) => metadataCache.getFileCache(file) !== null);
        } catch {
            return true;
        }
    };
    fill();
    if (indexed()) return;
    const ref = metadataCache.on("resolved", () => {
        fill();
        if (indexed()) metadataCache.offref(ref);
    });
    plugin.registerEvent(ref);
}

const none = (): undefined => undefined;
/** Nothing to keep: the device state lives in memory only. */
const memoryStore = { get: none, set: () => Promise.resolve() };
const noEntries = { list: () => [], get: () => undefined, onChange: () => none };
const nothingDone = (): Promise<{ done: number; failed: number; failedIds: string[] }> => Promise.resolve({ done: 0, failed: 0, failedIds: [] });

/** An empty comics tab, for comics that could not be wired: nothing to save, its list state in memory only. */
function emptyComicsTab(app: App, settings: SettingsRead): ViewTab {
    const lost = (): Promise<{ id: string; ok: boolean }> => Promise.resolve({ id: "", ok: false });
    const writer = { save: lost, saveQuiet: lost, remove: () => Promise.resolve(), setNotes: () => Promise.resolve(), readNotes: () => Promise.resolve(""), queueSave: none, flush: () => Promise.resolve(), nameTaken: () => false };
    const openers = comicsOpeners(app, noEntries, writer, settings, () => false);
    return comicsViewTab(app, noEntries, writer, settings, new ListStateStore(memoryStore, COMIC_LIST_STATE), openers);
}

/**
 * After a failed start the view, its ribbon entry and its command still exist: both tabs empty on the default
 * settings, whose "+" and "Add title" repeat the notice, instead of a command that leads nowhere.
 */
function registerEmptyView(plugin: Plugin): void {
    const defaults: ReadonlySettings = defaultSettings();
    const settings = { get: () => defaults, onChange: () => none };
    const openers = { openDetail: none, toggleFavorite: none, openEdit: none, openAdd: showLoadFailed, openSearchHelp: none, openShelfCustomize: none };
    const sources = { queueCover: none, refresh: () => Promise.resolve("noid" as const) };
    const state = new ListStateStore(memoryStore, WATCH_LIST_STATE);
    const credits = { of: () => ({ director: [], cast: [], studio: [] }), onChange: () => none };
    const bulk = { confirmDelete: () => Promise.resolve(false), remove: nothingDone, setStatus: nothingDone };
    try {
        const watchlist = watchlistViewTab(noEntries, settings, openers, sources, { state, credits, bulk, search: createTabSearch() });
        registerHoardView(plugin, [watchlist, emptyComicsTab(plugin.app, settings)], memoryStore, showLoadFailed);
    } catch (error) {
        console.error("[Hoard] could not register the view", error);
    }
}

/** The comics and their sources. */
interface ComicsParts {
    owner: ComicsWiring;
    sources: ComicSourcesWiring;
}

/**
 * The comics and their sources, on the keys and the Tenrai pace of the watchlist's sources; null when they cannot be
 * wired: the failure is logged and shown, and the watchlist goes on. A key change makes the comics' waiting fields due.
 */
function tryWireComics(plugin: Plugin, settings: SettingsWiring, local: LocalStore, sources: SourcesWiring): ComicsParts | null {
    try {
        const owner = wireComics(plugin, settings, showStorageNotice);
        const keys = () => ({ comicVine: sources.actions.key("comicVineKey"), tenrai: sources.actions.key("tenraiKey") });
        const endpoint = (): string => settings.settings.get().tenraiEndpoint;
        const comicSources = wireComicSources({ local, comics: owner, keys, endpoint, tenrai: sources.tenraiPace });
        sources.onKeysChanged(() => comicSources.cache.resetNoKey());
        return { owner, sources: comicSources };
    } catch (error) {
        console.error("[Hoard] could not load the comics", error);
        showLoadFailed();
        return null;
    }
}

/** The owners the bulk actions of the settings run over: the watchlist, and the comics when they are wired. */
function bulkOwners(watchlist: WatchlistWiring, sources: SourcesWiring, comics: ComicsParts | null) {
    const owners = [watchlistBulkOwner(watchlist.reader, watchlist.writer, sources.refresh, sources.cache)];
    if (comics) owners.push(comicsBulkOwner(comics.owner.reader, comics.owner.writer, comics.sources.refresh, comics.sources.cache));
    return owners;
}

/**
 * Settings first (they own the root folder), then the watchlist and the comics on their layout. A failure is logged
 * and shown once, and leaves an empty view; comics that cannot be wired leave the watchlist usable.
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
        let comics: ComicsParts | null = null;
        const sources = wireSources(plugin, { local, watchlist, endpoint: () => settings.settings.get().tenraiEndpoint, comicVine: () => testComicVine(comics?.sources ?? null) });
        comics = tryWireComics(plugin, settings, local, sources);
        const owners = bulkOwners(watchlist, sources, comics);
        const refreshAll = refreshAllAction(plugin.app, owners);
        wiredSources = { ...sources.actions, refreshAll: () => refreshAll.start() };
        const rewriteAll = rewriteAllAction(plugin.app, owners);
        wiredMaintenance = { rewriteAll: () => rewriteAll.start() };
        const skills = createSkillInstall({ app: plugin.app, store: local, version: plugin.manifest.version, onInstalled: showSkillsInstalled });
        wiredAgents = agentActions(skills);
        const search = createTabSearch();
        const folds = storedSeasonFolds(local);
        const providers = [watchlistAddProvider(watchlist, settings.settings, sources), ...(comics ? [comicsAddProvider(comics.owner, settings.settings, comics.sources)] : [])];
        // the owners are built below; the dialog asks for them once something is added
        const addTitle = addDialog(plugin.app, providers, (kind) => (id) => (kind === "comic" ? comicOpeners?.openDetail(id) : openers.openDetail(id)), () => Platform.isPhone);
        const openers = watchlistOpeners(plugin.app, watchlist, settings.settings, settings.layout, folds, sources, search, () => addTitle());
        const comicOpeners = comics
            ? comicsOpeners(plugin.app, comics.owner.reader, comics.owner.writer, settings.settings, (id) => openNote(plugin.app, settings.layout, id), () => addTitle("comic"), comics.sources)
            : undefined;
        const list = { state: new ListStateStore(local, WATCH_LIST_STATE), credits: listCredits(sources), bulk: tabBulk(plugin.app, watchlist, folds), search };
        const comicsTab =
            comics && comicOpeners
                ? comicsViewTab(plugin.app, comics.owner.reader, comics.owner.writer, settings.settings, new ListStateStore(local, COMIC_LIST_STATE), comicOpeners, comics.sources)
                : emptyComicsTab(plugin.app, settings.settings);
        // the command opens the dialog with the kind of the open tab on top
        registerHoardView(plugin, [watchlistViewTab(watchlist.reader, settings.settings, openers, sources.refresh, list), comicsTab], local, () => addTitle(kindOfTab(openTabId(local))));
        startReading(comics ? [watchlist.reader, comics.owner.reader] : [watchlist.reader]);
        fillSeasonsAtStart(plugin, () => sources.refresh.fillMissingSeasons());
        const stopSources = (): void => {
            sources.stop();
            comics?.sources.stop();
            refreshAll.stop();
            rewriteAll.stop();
            skills.stop();
        };
        return { settings, watchlist, comics: comics?.owner ?? null, stopSources };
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
            await Promise.all([parts.watchlist.writer.flush(), parts.comics?.writer.flush()]);
            await parts.settings.unload();
        },
    };
}
