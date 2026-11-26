import type { Plugin } from "obsidian";
import { Platform, parseYaml, stringifyYaml } from "obsidian";
import { showBaseFilterMissing, showLoadFailed, showNewerLocalData, showStorageNotice } from "../notices";
import { defaultSettings } from "../../modules/settings/domain/defaults";
import { LocalStore } from "../../shared/storage/LocalStore";
import { storedSeasonFolds } from "./seasonFolds";
import type { MaintenanceActions } from "../../modules/settings/ui/maintenanceRows";
import type { SourcesActions } from "../../modules/settings/ui/sourceRows";
import { refreshAllAction } from "./refreshAllAction";
import { rewriteAllAction } from "./rewriteAllAction";
import { type SettingsWiring, lazyMaintenanceActions, lazySourcesActions, registerSettingsTab, startSettings } from "./settings";
import { wireSources } from "./sources";
import { WATCH_LIST_STATE } from "../../modules/watchlist/domain/listState";
import { COMIC_LIST_STATE } from "../../modules/comics/domain/listConfig";
import type { ReadonlySettings, SettingsRead } from "../../modules/settings/exports";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import type { App } from "obsidian";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsWiring, comicsAddProvider, comicsOpeners, comicsViewTab, wireComics } from "./comics";
import { addDialog, kindOfTab } from "./addDialog";
import { registerHoardView } from "./hoardView";
import { openNote } from "./owners";
import { openTabId } from "../HoardView";
import { type WatchlistWiring, createTabSearch, listCredits, tabBulk, watchlistAddProvider, watchlistOpeners, watchlistViewTab, wireWatchlist } from "./watchlist";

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

/** The comics, or null when they cannot be wired: the failure is logged and shown, and the watchlist goes on. */
function tryWireComics(plugin: Plugin, settings: SettingsWiring): ComicsWiring | null {
    try {
        return wireComics(plugin, settings, showStorageNotice);
    } catch (error) {
        console.error("[Hoard] could not load the comics", error);
        showLoadFailed();
        return null;
    }
}

/**
 * Settings first (they own the root folder), then the watchlist and the comics on their layout. A failure is logged
 * and shown once, and leaves an empty view; comics that cannot be wired leave the watchlist usable.
 */
async function start(plugin: Plugin): Promise<Started | null> {
    let wiredSources: SourcesActions | undefined;
    let wiredMaintenance: MaintenanceActions | undefined;
    try {
        const yaml = { parse: parseYaml, stringify: stringifyYaml };
        const settings = await startSettings(plugin.app.vault, yaml, (ref) => plugin.registerEvent(ref), showStorageNotice);
        // registered at once: a failure in the wiring after this must not leave the user without a settings tab
        registerSettingsTab(plugin, settings, lazySourcesActions(() => wiredSources), lazyMaintenanceActions(() => wiredMaintenance));
        if (settings.filterMissing) showBaseFilterMissing(settings.layout().basePath);
        const local = new LocalStore(plugin);
        await local.load();
        if (!local.isWritable) showNewerLocalData();
        const watchlist = wireWatchlist(plugin, settings, showStorageNotice);
        const comics = tryWireComics(plugin, settings);
        const sources = wireSources(plugin, { local, watchlist, endpoint: () => settings.settings.get().tenraiEndpoint });
        const refreshAll = refreshAllAction(plugin.app, watchlist.reader, sources.refresh, sources.cache);
        wiredSources = { ...sources.actions, refreshAll: () => refreshAll.start() };
        const rewriteAll = rewriteAllAction(plugin.app, watchlist.reader, watchlist.writer);
        wiredMaintenance = { rewriteAll: () => rewriteAll.start() };
        const search = createTabSearch();
        const folds = storedSeasonFolds(local);
        const providers = [watchlistAddProvider(watchlist, settings.settings, sources), ...(comics ? [comicsAddProvider(comics, settings.settings)] : [])];
        // the owners are built below; the dialog asks for them once something is added
        const addTitle = addDialog(plugin.app, providers, (kind) => (id) => (kind === "comic" ? comicOpeners?.openDetail(id) : openers.openDetail(id)), () => Platform.isPhone);
        const openers = watchlistOpeners(plugin.app, watchlist, settings.settings, settings.layout, folds, sources, search, () => addTitle());
        const comicOpeners = comics
            ? comicsOpeners(plugin.app, comics.reader, comics.writer, settings.settings, (id) => openNote(plugin.app, settings.layout, id), () => addTitle("comic"))
            : undefined;
        const list = { state: new ListStateStore(local, WATCH_LIST_STATE), credits: listCredits(sources), bulk: tabBulk(plugin.app, watchlist, folds), search };
        const comicsTab =
            comics && comicOpeners
                ? comicsViewTab(plugin.app, comics.reader, comics.writer, settings.settings, new ListStateStore(local, COMIC_LIST_STATE), comicOpeners)
                : emptyComicsTab(plugin.app, settings.settings);
        // the command opens the dialog with the kind of the open tab on top
        registerHoardView(plugin, [watchlistViewTab(watchlist.reader, settings.settings, openers, sources.refresh, list), comicsTab], local, () => addTitle(kindOfTab(openTabId(local))));
        startReading(comics ? [watchlist.reader, comics.reader] : [watchlist.reader]);
        sources.refresh.fillMissingSeasons();
        const stopSources = (): void => {
            sources.stop();
            refreshAll.stop();
            rewriteAll.stop();
        };
        return { settings, watchlist, comics, stopSources };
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
