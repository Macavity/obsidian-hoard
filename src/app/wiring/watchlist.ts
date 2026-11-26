import type { App, FileManager, MetadataCache, Plugin, Vault, Workspace } from "obsidian";
import { Platform, stringifyYaml } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { AddWizardModal } from "../../modules/add/ui/AddWizardModal";
import type { SettingsRead } from "../../modules/settings/exports";
import { sourceKeyOf } from "../../modules/watchlist/domain/sourceKey";
import type { SourceCache } from "../../modules/watchlist/services/SourceCache";
import type { SourceGateway } from "../../modules/watchlist/services/SourceGateway";
import type { SourceRefreshService } from "../../modules/watchlist/services/SourceRefreshService";
import { type WatchlistRead, WatchlistReader } from "../../modules/watchlist/services/WatchlistReader";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { setStatusMany } from "../../modules/watchlist/services/bulkActions";
import { removeMany } from "../../shared/services/bulkActions";
import { createPartAdder } from "../../modules/watchlist/ui/collectionAdd";
import { CollectionModal } from "../../modules/watchlist/ui/CollectionModal";
import type { DetailCollections, DetailSources } from "../../modules/watchlist/ui/detailContext";
import { toggleFavorite } from "../../modules/watchlist/ui/favoriteAction";
import { openAddCredit } from "../../modules/watchlist/ui/addCreditAction";
import { type DetailActions, DetailModal } from "../../modules/watchlist/ui/DetailModal";
import { EditModal } from "../../modules/watchlist/ui/EditModal";
import { progressMount } from "../../modules/watchlist/ui/progressSection";
import { createWatchlistAddProvider } from "../../modules/watchlist/ui/watchlistAddProvider";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { CardSources, TabBulk, WatchlistOpeners } from "../../modules/watchlist/ui/tabTypes";
import { type TabCredits, watchlistTabSpec } from "../../modules/watchlist/ui/WatchlistTab";
import { ListTab } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import { creditQuery } from "../../modules/watchlist/domain/listSearch";
import { shownCredits } from "../../modules/watchlist/domain/shown";
import { toIsoDate } from "../../shared/domain/date";
import { t } from "../../shared/i18n";
import { noteFile } from "../../shared/storage/noteWrite";
import type { Notify } from "../../shared/storage/storageTypes";
import type { VaultLayout } from "../../shared/storage/VaultLayout";
import { HOARD_ICON, HOARD_VIEW_TYPE, HoardView, openHoardView } from "../HoardView";
import type { StoredSeasonFolds } from "./seasonFolds";
import type { SettingsWiring } from "./settings";

export interface WatchlistWiring {
    reader: WatchlistReader;
    writer: WatchlistWriter;
}

export type WatchlistHost = Pick<Plugin, "register"> & {
    app: { vault: Vault; metadataCache: MetadataCache; fileManager: FileManager };
};

/**
 * Builds the watchlist reader and writer on the layout of the settings wiring and starts the writer; the caller
 * starts the reader (`reader.start()`) once the workspace layout is ready, so a failed read leaves the wiring usable. A root that moves to a synced base
 * makes the reader read again, and the first note write creates the base file.
 */
export function wireWatchlist(plugin: WatchlistHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): WatchlistWiring {
    const { vault, metadataCache, fileManager } = plugin.app;
    const reader = new WatchlistReader(vault, metadataCache, settings.layout);
    const writer = new WatchlistWriter(vault, fileManager, settings.layout, reader, { stringify: stringifyYaml }, notify, () => settings.store.ensureBase());
    plugin.register(settings.onRootChanged(() => reader.rescan()));
    plugin.register(() => reader.stop());
    plugin.register(() => writer.stop());
    writer.start();
    return { reader, writer };
}

const isPhone = (): boolean => Platform.isPhone;

/** Opens the note of `id` in the active tab; false when it is gone. */
function openNote(app: Pick<App, "vault" | "workspace">, layout: () => VaultLayout, id: string): boolean {
    const file = noteFile(app.vault, layout().pathOf(id));
    if (!file) return false;
    app.workspace
        .getLeaf(false)
        .openFile(file)
        .catch((e: unknown) => console.error("[Hoard] could not open the note", e));
    return true;
}

/** What adding a title and the detail view need from the sources wiring. */
export interface WatchlistSources {
    gateway: Pick<SourceGateway, "search" | "details" | "resolveLink" | "collection" | "hasKey">;
    refresh: Pick<SourceRefreshService, "adopt" | "refreshDue" | "refresh">;
    cache: Pick<SourceCache, "get" | "onChange">;
}

/** The detail view's view of the cache (looked up by the entry's source key) and of the refresh service. */
function detailSources(sources: WatchlistSources): DetailSources {
    return {
        data: (e) => {
            const key = sourceKeyOf(e);
            return key ? sources.cache.get(key) : undefined;
        },
        onChange: (cb) => sources.cache.onChange(cb),
        refreshDue: (id) => sources.refresh.refreshDue(id),
        refresh: (id, what) => sources.refresh.refresh(id, what),
    };
}

/**
 * The search of the open watchlist tab, for the detail view, which the wiring opens and the tab does not know: the
 * tab registers itself when the view mounts and leaves when it is destroyed. A search without an open tab is dropped.
 */
export interface TabSearch {
    /** Sets the search of the open tab; returns the unregister. */
    attach(tab: { searchFor(query: string): void }): () => void;
    searchFor(query: string): void;
}

export function createTabSearch(): TabSearch {
    let current: { searchFor(query: string): void } | null = null;
    return {
        attach: (tab) => {
            current = tab;
            return () => {
                if (current === tab) current = null;
            };
        },
        searchFor: (query) => current?.searchFor(query),
    };
}

/** The names each entry shows in the detail view (override or cache, plus hand-added), for the list search. */
export function listCredits(sources: Pick<WatchlistSources, "cache">): TabCredits {
    return {
        of: (e) => {
            const key = sourceKeyOf(e);
            const shown = shownCredits(e, key ? sources.cache.get(key) : undefined);
            return { director: shown.director.map((c) => c.name), cast: shown.cast.map((c) => c.name), studio: shown.studio };
        },
        onChange: (cb) => sources.cache.onChange(cb),
    };
}

/**
 * The collection button of the detail view and its dialog: films in the library open their detail view, missing
 * parts are added as films to watch with their source data in the cache.
 */
function detailCollections(app: App, watchlist: WatchlistWiring, settings: SettingsRead, sources: WatchlistSources, openDetail: (id: string) => void): DetailCollections {
    const addParts = createPartAdder(sources.gateway, watchlist.writer, sources.refresh, settings);
    return {
        hasKey: () => sources.gateway.hasKey("tmdb"),
        find: (ids) => sources.gateway.collection(ids),
        // a part in the library replaces the detail view behind the dialog instead of stacking on it
        open: (collection, closeDetail) => {
            const openPart = (id: string): void => {
                closeDetail();
                openDetail(id);
            };
            new CollectionModal(app, collection, watchlist.reader, settings, openPart, addParts, isPhone()).open();
        },
    };
}

/**
 * Where a card, "+" and the command "Add title" lead: the detail view of the entry, with its progress section and the
 * collapsed seasons kept on the device, and the edit form, from the card menu and the detail view alike; a new id
 * from the edit form takes the collapsed seasons along. "+" and the command open the add dialog; the detail view of
 * a title opens once it is added. A film's detail view shows its TMDB collection.
 */
export function watchlistOpeners(
    app: App,
    watchlist: WatchlistWiring,
    settings: SettingsRead,
    layout: () => VaultLayout,
    folds: StoredSeasonFolds,
    sources: WatchlistSources,
    tabSearch: Pick<TabSearch, "searchFor">,
): WatchlistOpeners {
    const openEdit = (id: string): void => {
        new EditModal(app, id, watchlist.reader, watchlist.writer, isPhone, (from, to) => folds.renamed(from, to)).open();
    };
    const detail = detailSources(sources);
    const actions: DetailActions = {
        openEdit,
        openNote: (id) => openNote(app, layout, id),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        renamed: (from, to) => folds.renamed(from, to),
        removed: (id) => folds.removed(id),
        addCredit: (id, field, saved) => openAddCredit(app, id, field, watchlist.reader, watchlist.writer, detail, isPhone(), saved),
        searchCredit: (kind, name) => tabSearch.searchFor(creditQuery(kind, name)),
    };
    const mountProgress = progressMount(watchlist.reader, watchlist.writer, settings, folds, () => toIsoDate(new Date()));
    const openDetail = (id: string): void => {
        const entry = watchlist.reader.get(id);
        if (entry) new DetailModal(app, entry, watchlist.reader, watchlist.writer, settings, actions, isPhone, mountProgress, detail, collections).open();
    };
    const collections = detailCollections(app, watchlist, settings, sources, openDetail);
    const provider = createWatchlistAddProvider(sources.gateway, watchlist.reader, watchlist.writer, sources.refresh, settings, isPhone);
    return {
        openDetail,
        openEdit,
        toggleFavorite: (id) => toggleFavorite(id, watchlist.reader, watchlist.writer, () => new Date()),
        openAdd: () => new AddWizardModal(app, [provider], { onAdded: (done) => openDetail(done.id) }, isPhone).open(),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
}

/**
 * The selection's delete (after the question, notes to the trash) and status, through the writer; a title really
 * removed drops its collapsed seasons, as the single delete does.
 */
export function tabBulk(app: App, watchlist: WatchlistWiring, folds: Pick<StoredSeasonFolds, "removed">): TabBulk {
    const writer = {
        remove: async (id: string): Promise<void> => {
            await watchlist.writer.remove(id);
            folds.removed(id);
        },
    };
    return {
        confirmDelete: (count, hidden) =>
            confirmAction(app, {
                title: t("list.select.delete"),
                body: hidden > 0 ? t("list.select.deleteConfirmHidden", { count, hidden }) : t("list.select.deleteConfirm", { count }),
                confirmLabel: t("list.select.deleteButton"),
            }),
        remove: (ids) => removeMany(ids, writer),
        setStatus: (ids, status) => setStatusMany(ids, status, watchlist.reader, watchlist.writer, () => new Date()),
    };
}

export type ViewHost = Pick<Plugin, "registerView" | "addRibbonIcon" | "addCommand"> & { app: { workspace: Workspace } };

/**
 * Registers the Hoard view with the watchlist tab, the ribbon entry and the commands "Open panel" and "Add title";
 * the host removes them on unload. Ribbon and "Open panel" bring an open view to the front instead of opening a
 * second one; "Add title" does the same, then opens the add dialog (also when the view could not be opened).
 */
export function registerWatchlistView(
    plugin: ViewHost,
    entries: WatchlistRead,
    settings: SettingsRead,
    openers: WatchlistOpeners,
    cards: CardSources,
    list: { state: ListStateStore; credits: TabCredits; bulk: TabBulk; search: TabSearch },
): void {
    plugin.registerView(
        HOARD_VIEW_TYPE,
        (leaf) =>
            new HoardView(leaf, (host) => {
                const spec = watchlistTabSpec(entries, settings, openers, cards, list.state, list.credits, list.bulk);
                const tab = new ListTab(host, spec, isPhone);
                const detach = list.search.attach(tab);
                return {
                    destroy: () => {
                        detach();
                        tab.destroy();
                    },
                };
            }),
    );
    const show = (): Promise<void> =>
        openHoardView(plugin.app.workspace).catch((error: unknown) => console.error("[Hoard] could not open the view", error));
    const open = (): void => void show();
    plugin.addRibbonIcon(HOARD_ICON, t("app.ribbon"), open);
    plugin.addCommand({ id: "open-panel", name: t("app.commands.openPanel"), callback: open });
    plugin.addCommand({ id: "add-title", name: t("app.commands.addTitle"), callback: () => void show().then(() => openers.openAdd()) });
}
