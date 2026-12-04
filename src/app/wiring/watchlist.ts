import type { App } from "obsidian";
import { Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { addOwner, type AddOwner } from "../../modules/add/domain/provider";
import type { SettingsRead } from "../../modules/settings/exports";
import { type WatchGapField, watchGaps } from "../../modules/watchlist/domain/gaps";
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
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { openAddCredit } from "../../modules/watchlist/ui/addCreditAction";
import { type DetailActions, DetailModal } from "../../modules/watchlist/ui/DetailModal";
import { EditModal } from "../../modules/watchlist/ui/EditModal";
import { progressMount } from "../../modules/watchlist/ui/progressSection";
import { createWatchlistAddCreator } from "../../modules/watchlist/ui/watchlistAddCreator";
import { createWatchlistAddFinder } from "../../modules/watchlist/ui/watchlistAddFinder";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { CardSources, TabBulk, WatchlistOpeners } from "../../modules/watchlist/ui/tabTypes";
import { type TabCredits, watchlistTabSpec } from "../../modules/watchlist/ui/WatchlistTab";
import { ListTab, type ListGaps } from "../../design-system/ListTab";
import type { DetailGaps } from "../../design-system/GapIcons";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import { creditQuery } from "../../modules/watchlist/domain/listSearch";
import { shownCredits } from "../../modules/watchlist/domain/shown";
import { toIsoDate } from "../../shared/domain/date";
import { t } from "../../shared/i18n";
import type { Notify } from "../../shared/storage/storageTypes";
import type { VaultLayout } from "../../shared/storage/VaultLayout";
import { HOARD_ICON } from "../HoardView";
import type { ViewTab } from "../../design-system/ViewTabs";
import { confirmBulkDelete, openNote, type OwnerHost, wireOwner } from "./owners";
import type { StoredSeasonFolds } from "./seasonFolds";
import type { RefreshOwner } from "./refreshAllAction";
import type { SettingsWiring } from "./settings";

export interface WatchlistWiring {
    reader: WatchlistReader;
    writer: WatchlistWriter;
}

/** Builds and starts the watchlist reader and writer; see `wireOwner`. */
export function wireWatchlist(plugin: OwnerHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): WatchlistWiring {
    return wireOwner(plugin, settings, notify, { Reader: WatchlistReader, Writer: WatchlistWriter });
}

const isPhone = (): boolean => Platform.isPhone;

/** The watchlist as "Refresh all titles" and the missing data runs see it; gaps from the cache's last checks and the TMDB key. */
export function watchlistBulkOwner(
    entries: Pick<WatchlistRead, "list">,
    refresh: Pick<SourceRefreshService, "refreshEntry">,
    cache: Pick<SourceCache, "prune" | "lastResult">,
    gateway: Pick<SourceGateway, "hasKey">,
): RefreshOwner {
    const checks = { lastResult: (key: string, field: WatchGapField) => cache.lastResult(key, field) };
    return {
        ids: () => entries.list().map((e) => e.id),
        idsWithSource: () => entries.list().flatMap((e) => (sourceKeyOf(e) ? [e.id] : [])),
        gaps: () => {
            const keys = { tmdb: gateway.hasKey("tmdb") };
            return entries.list().flatMap((e) => watchGaps(e, checks, keys));
        },
        refreshEntry: (id) => refresh.refreshEntry(id),
        prune: () => cache.prune(new Set(entries.list().flatMap((e) => sourceKeyOf(e) ?? []))),
    };
}

/** What adding a title and the detail view need from the sources wiring. */
export interface WatchlistSources {
    gateway: Pick<SourceGateway, "search" | "details" | "resolveLink" | "hasKey">;
    refresh: Pick<SourceRefreshService, "adopt" | "refreshDue" | "refresh" | "collection">;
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
        find: (entry) => sources.refresh.collection(entry),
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

/** The watchlist's side of the add dialog, on the sources and the writer. */
export function watchlistAddOwner(watchlist: WatchlistWiring, settings: SettingsRead, sources: WatchlistSources): AddOwner {
    const finder = createWatchlistAddFinder(sources.gateway, watchlist.reader);
    const creator = createWatchlistAddCreator({ gateway: sources.gateway, entries: watchlist.reader, writer: watchlist.writer, refresh: sources.refresh, settings, isPhone });
    return addOwner(finder, creator);
}

/**
 * Where a card and "+" lead: the detail view of the entry, with its progress section and the collapsed seasons kept on
 * the device, and the edit form, from the card menu and the detail view alike; a new id from the edit form takes the
 * collapsed seasons along. "+" runs `openAdd`, the add dialog of both owners. A film's detail view shows its TMDB
 * collection. `gaps`, asked each time a detail view opens, gives it the icons of the entry's missing data.
 */
export function watchlistOpeners(
    app: App,
    watchlist: WatchlistWiring,
    settings: SettingsRead,
    layout: () => VaultLayout,
    folds: StoredSeasonFolds,
    sources: WatchlistSources,
    tabSearch: Pick<TabSearch, "searchFor">,
    openAdd: () => void,
    gaps?: () => DetailGaps | undefined,
): WatchlistOpeners {
    const openEdit = (id: string): void => {
        new EditModal(app, id, watchlist.reader, watchlist.writer, isPhone, settings, (from, to) => folds.renamed(from, to)).open();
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
        const shown = gaps?.();
        if (entry) new DetailModal(app, entry, watchlist.reader, watchlist.writer, settings, shown ? { ...actions, gaps: shown } : actions, isPhone, mountProgress, detail, collections).open();
    };
    const collections = detailCollections(app, watchlist, settings, sources, openDetail);
    return {
        openDetail,
        openEdit,
        toggleFavorite: (id) => toggleFavorite(id, watchlist.reader, watchlist.writer, () => new Date()),
        openAdd,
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
        confirmDelete: (count, hidden) => confirmBulkDelete(app, count, hidden),
        remove: (ids) => removeMany(ids, writer),
        setStatus: (ids, status) => setStatusMany(ids, status, watchlist.reader, watchlist.writer, () => new Date()),
    };
}

/** The watchlist's tab of the Hoard view; the open tab takes the search the detail view sets. */
export function watchlistViewTab(
    entries: WatchlistRead,
    settings: SettingsRead,
    openers: WatchlistOpeners,
    cards: CardSources,
    list: { state: ListStateStore; credits: TabCredits; bulk: TabBulk; search: TabSearch; gaps?: ListGaps },
): ViewTab {
    return {
        id: "watchlist",
        label: t("app.tabs.watchlist"),
        icon: HOARD_ICON,
        mount: (host) => {
            const spec = { ...watchlistTabSpec(entries, settings, openers, cards, list.state, list.credits, list.bulk), ...(list.gaps ? { gaps: list.gaps } : {}) };
            const tab = new ListTab(host, spec, isPhone);
            const detach = list.search.attach(tab);
            return {
                destroy: () => {
                    detach();
                    tab.destroy();
                },
            };
        },
    };
}
