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
import { fillGapsAction, ownerFillAction, type RefreshOwner, refreshAllAction } from "./refreshAllAction";
import { detailGaps, gapsTexts, listGaps, type OwnerGaps, ownerGaps } from "./gapsSpec";
import type { BulkAction } from "./bulkRun";
import type { DetailGaps } from "../../design-system/GapIcons";
import type { ListGaps } from "../../design-system/ListTab";
import type { RootActions } from "../../modules/settings/ui/rootRow";
import { type SettingsWiring, agentActions, lazyAgentActions, lazyMaintenanceActions, lazyRootActions, lazySourcesActions, registerSettingsTab, startSettings } from "./settings";
import { RootMover, rootActions } from "./rootMove";
import { wireSources } from "./sources";
import { WATCH_LIST_STATE } from "../../modules/watchlist/domain/listState";
import { COMIC_LIST_STATE } from "../../modules/comics/domain/listConfig";
import { BOOK_LIST_STATE } from "../../modules/books/domain/listConfig";
import type { ReadonlySettings, SettingsRead } from "../../modules/settings/exports";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import type { App } from "obsidian";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsWiring, comicsAddProvider, comicsBulkOwner, comicsOpeners, comicsViewTab, wireComics } from "./comics";
import { type ComicSourcesWiring, testComicVine, wireComicSources } from "./comicSources";
import { type BooksWiring, booksAddProvider, booksBulkOwner, booksOpeners, booksViewTab, wireBooks } from "./books";
import { type BookSourcesWiring, wireBookSources } from "./bookSources";
import type { SourcesWiring } from "./sources";
import { addDialog, kindOfTab } from "./addDialog";
import type { AddKind } from "../../modules/add/exports";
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
    /** Null when the books could not be wired; the other owners stay usable. */
    books: BooksWiring | null;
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

const lost = (): Promise<{ id: string; ok: boolean }> => Promise.resolve({ id: "", ok: false });
/** The writer of an empty tab: nothing is saved. */
const noWriter = { save: lost, saveQuiet: lost, remove: () => Promise.resolve(), setNotes: () => Promise.resolve(), readNotes: () => Promise.resolve(""), queueSave: none, flush: () => Promise.resolve(), nameTaken: () => false };

/** An empty comics tab, for comics that could not be wired: nothing to save, its list state in memory only. */
function emptyComicsTab(app: App, settings: SettingsRead): ViewTab {
    const openers = comicsOpeners(app, noEntries, noWriter, settings, () => false);
    return comicsViewTab(app, noEntries, noWriter, settings, new ListStateStore(memoryStore, COMIC_LIST_STATE), openers);
}

/** An empty books tab, for books that could not be wired: nothing to save, its list state in memory only. */
function emptyBooksTab(app: App, settings: SettingsRead): ViewTab {
    const openers = booksOpeners(app, noEntries, noWriter, settings, () => false);
    return booksViewTab(app, noEntries, noWriter, settings, new ListStateStore(memoryStore, BOOK_LIST_STATE), openers);
}

/**
 * After a failed start the view, its ribbon entry and its command still exist: all tabs empty on the default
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
        registerHoardView(plugin, [watchlist, emptyComicsTab(plugin.app, settings), emptyBooksTab(plugin.app, settings)], memoryStore, showLoadFailed);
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
        const keys = () => {
            const v = sources.keys();
            return { comicVine: v.comicVineKey ?? "", tenrai: v.tenraiKey ?? "" };
        };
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

/** The books and their sources. */
interface BooksParts {
    owner: BooksWiring;
    sources: BookSourcesWiring;
}

/** The books and their sources; null when they cannot be wired: the failure is logged and shown, and the other owners go on. */
function tryWireBooks(plugin: Plugin, settings: SettingsWiring, local: LocalStore): BooksParts | null {
    try {
        const owner = wireBooks(plugin, settings, showStorageNotice);
        return { owner, sources: wireBookSources({ local, books: owner }) };
    } catch (error) {
        console.error("[Hoard] could not load the books", error);
        showLoadFailed();
        return null;
    }
}

/** Opens Obsidian's settings on Hoard's tab; `app.setting` is not in the public typings. */
function openHoardSettings(app: App): void {
    const setting = (app as App & { setting?: { open(): void; openTabById(id: string): void } }).setting;
    setting?.open();
    setting?.openTabById("hoard");
}

/** A key change as a gaps change source: which gaps are fillable depends on the keys, whether or not the cache changed. */
const keyChanges = (sources: SourcesWiring): { onChange(cb: () => void): () => void } => ({
    onChange: (cb) =>
        sources.onKeysChanged(() => {
            cb();
            return Promise.resolve();
        }),
});

/** An owner's gaps UI: the tab's icons, the owner side the detail views reuse, and the one fill run it shares. */
interface GapsWiring {
    tab: ListGaps;
    detail: DetailGaps;
    owner: OwnerGaps;
    fill: BulkAction;
}

/** Wires one owner's gaps: titles and entry openers from the owner, changes from its reader and cache, fetching by its fill run. */
function gapsWiring(
    app: App,
    owner: RefreshOwner,
    parts: { names: { get(id: string): { name: string } | undefined }; changes: { onChange(cb: () => void): () => void }[]; openEntry(id: string): void; totals: "seasons" | "chapters" | "pages" },
): GapsWiring {
    const fill = ownerFillAction(app, owner);
    const gaps = ownerGaps(owner, parts.names, parts.changes.map((c) => (cb: () => void) => c.onChange(cb)), {
        fill: (ids) => fill.startFor(ids),
        openEntry: (id) => parts.openEntry(id),
        openSettings: () => openHoardSettings(app),
    });
    const texts = gapsTexts(parts.totals);
    return { tab: listGaps(app, gaps, texts), detail: detailGaps(app, gaps, texts, owner), owner: gaps, fill };
}

/** The owners the bulk actions of the settings run over: the watchlist, and the comics and the books when they are wired; `all` in that order. */
function bulkOwners(watchlist: WatchlistWiring, sources: SourcesWiring, comics: ComicsParts | null, books: BooksParts | null) {
    const watch = watchlistBulkOwner(watchlist.reader, sources.refresh, sources.cache, sources.gateway);
    const comic = comics ? comicsBulkOwner(comics.owner.reader, comics.sources.refresh, comics.sources.cache, comics.sources.gateway) : undefined;
    const book = books ? booksBulkOwner(books.owner.reader, books.sources.refresh, books.sources.cache) : undefined;
    return { watchlist: watch, comics: comic, books: book, all: [watch, ...(comic ? [comic] : []), ...(book ? [book] : [])] };
}

/**
 * The books' openers (none without books), their tab and their gaps UI; without books an empty tab, so the view keeps
 * its tabs. Open Library needs no key, so only the reader and the cache change the gaps.
 */
function booksView(
    app: App,
    books: BooksParts | null,
    owner: RefreshOwner | undefined,
    settings: SettingsWiring,
    local: LocalStore,
    addTitle: (kind?: AddKind) => void,
): { openers: DetailOpener; tab: ViewTab; gaps?: GapsWiring } {
    if (!books) return { openers: undefined, tab: emptyBooksTab(app, settings.settings) };
    let gaps: GapsWiring | undefined;
    const openers = booksOpeners(app, books.owner.reader, books.owner.writer, settings.settings, (id) => openNote(app, settings.layout, id), () => addTitle("book"), books.sources, () => gaps?.detail);
    gaps = owner && gapsWiring(app, owner, { names: books.owner.reader, changes: [books.owner.reader, books.sources.cache], openEntry: (id) => openers.openDetail(id), totals: "pages" });
    const tab = booksViewTab(app, books.owner.reader, books.owner.writer, settings.settings, new ListStateStore(local, BOOK_LIST_STATE), openers, books.sources, gaps?.tab);
    return { openers, tab, ...(gaps ? { gaps } : {}) };
}

/** The detail view that opens after the add dialog added an entry of `kind`. */
type DetailOpener = { openDetail(id: string): void } | undefined;
const detailByKind = (kind: AddKind, owners: { watchlist: DetailOpener; comics: DetailOpener; books: DetailOpener }) => (id: string): void => {
    const opener = kind === "comic" ? owners.comics : kind === "book" ? owners.books : owners.watchlist;
    opener?.openDetail(id);
};

/**
 * Settings first (they own the root folder), then the watchlist, the comics and the books on their layout. A failure
 * is logged and shown once, and leaves an empty view; comics or books that cannot be wired leave the others usable.
 */
async function start(plugin: Plugin): Promise<Started | null> {
    let wiredSources: SourcesActions | undefined;
    let wiredMaintenance: MaintenanceActions | undefined;
    let wiredAgents: AgentActions | undefined;
    let wiredRoot: RootActions | undefined;
    try {
        const yaml = { parse: parseYaml, stringify: stringifyYaml };
        const settings = await startSettings(plugin.app.vault, yaml, (ref) => plugin.registerEvent(ref), showStorageNotice);
        // registered at once: a failure in the wiring after this must not leave the user without a settings tab
        registerSettingsTab(plugin, settings, lazySourcesActions(() => wiredSources), lazyMaintenanceActions(() => wiredMaintenance), lazyAgentActions(() => wiredAgents), lazyRootActions(() => wiredRoot, settings.layout));
        if (settings.filterMissing) showBaseFilterMissing(settings.layout().basePath);
        const local = new LocalStore(plugin);
        await local.load();
        if (!local.isWritable) showNewerLocalData();
        const watchlist = wireWatchlist(plugin, settings, showStorageNotice);
        let comics: ComicsParts | null = null;
        const sources = wireSources(plugin, { local, watchlist, endpoint: () => settings.settings.get().tenraiEndpoint, comicVine: () => testComicVine(comics?.sources ?? null) });
        comics = tryWireComics(plugin, settings, local, sources);
        const books = tryWireBooks(plugin, settings, local);
        // a secret may have appeared since the last session without Hoard seeing it
        void sources.syncKeys().catch((error: unknown) => console.error("[Hoard] could not refresh the keys", error));
        const owned = [watchlist, ...(comics ? [comics.owner] : []), ...(books ? [books.owner] : [])];
        const owners = bulkOwners(watchlist, sources, comics, books);
        const refreshAll = refreshAllAction(plugin.app, owners.all);
        wiredSources = { ...sources.actions, refreshAll: () => refreshAll.start() };
        const fillGaps = fillGapsAction(plugin.app, owners.all);
        wiredMaintenance = { fetchMissingTotals: () => fillGaps.start() };
        const skills = createSkillInstall({ app: plugin.app, store: local, version: plugin.manifest.version, onInstalled: showSkillsInstalled });
        wiredAgents = agentActions(skills);
        const mover = new RootMover(plugin.app.vault, plugin.app.fileManager, settings.layout,
            async () => { await Promise.all(owned.map((o) => o.writer.flush())); },
            settings.createBaseAt, settings.relocate);
        wiredRoot = rootActions(plugin.app, mover, settings.layout, () => owned.reduce((sum, o) => sum + o.reader.list().length, 0));
        const search = createTabSearch();
        const folds = storedSeasonFolds(local);
        const providers = [
            watchlistAddProvider(watchlist, settings.settings, sources), ...(comics ? [comicsAddProvider(comics.owner, settings.settings, comics.sources)] : []),
            ...(books ? [booksAddProvider(books.owner, settings.settings, books.sources)] : []),
        ];
        // the owners are built below; the dialog asks for them once something is added
        const addTitle = addDialog(plugin.app, providers, (kind) => detailByKind(kind, { watchlist: openers, comics: comicOpeners, books: booksParts.openers }), () => Platform.isPhone);
        const openers = watchlistOpeners(plugin.app, watchlist, settings.settings, settings.layout, folds, sources, search, () => addTitle(), () => watchlistGaps.detail);
        const comicOpeners = comics
            ? comicsOpeners(plugin.app, comics.owner.reader, comics.owner.writer, settings.settings, (id) => openNote(plugin.app, settings.layout, id), () => addTitle("comic"), comics.sources, () => comicsGaps?.detail)
            : undefined;
        const booksParts = booksView(plugin.app, books, owners.books, settings, local, addTitle);
        // one fill run per owner, shared by the tab's gaps dialog; stopped on unload
        const watchlistGaps = gapsWiring(plugin.app, owners.watchlist, { names: watchlist.reader, changes: [watchlist.reader, sources.cache, keyChanges(sources)], openEntry: (id) => openers.openDetail(id), totals: "seasons" });
        const comicsGaps =
            comics && owners.comics && gapsWiring(plugin.app, owners.comics, { names: comics.owner.reader, changes: [comics.owner.reader, comics.sources.cache, keyChanges(sources)], openEntry: (id) => comicOpeners?.openDetail(id), totals: "chapters" });
        const list = { state: new ListStateStore(local, WATCH_LIST_STATE), credits: listCredits(sources), bulk: tabBulk(plugin.app, watchlist, folds), search, gaps: watchlistGaps.tab };
        const comicsTab =
            comics && comicOpeners
                ? comicsViewTab(plugin.app, comics.owner.reader, comics.owner.writer, settings.settings, new ListStateStore(local, COMIC_LIST_STATE), comicOpeners, comics.sources, comicsGaps?.tab)
                : emptyComicsTab(plugin.app, settings.settings);
        // the command opens the dialog with the kind of the open tab on top
        registerHoardView(plugin, [watchlistViewTab(watchlist.reader, settings.settings, openers, sources.refresh, list), comicsTab, booksParts.tab], local, () => addTitle(kindOfTab(openTabId(local))));
        startReading(owned.map((o) => o.reader));
        const stopSources = (): void => {
            sources.stop();
            comics?.sources.stop();
            books?.sources.stop();
            refreshAll.stop();
            fillGaps.stop();
            watchlistGaps.fill.stop();
            comicsGaps?.fill.stop();
            booksParts.gaps?.fill.stop();
            skills.stop();
        };
        return { settings, watchlist, comics: comics?.owner ?? null, books: books?.owner ?? null, stopSources };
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
            await Promise.all([parts.watchlist.writer.flush(), parts.comics?.writer.flush(), parts.books?.writer.flush()]);
            await parts.settings.unload();
        },
    };
}
