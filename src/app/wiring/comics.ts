import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import type { DetailGaps } from "../../design-system/GapIcons";
import { ListTab, type ListGaps } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsRead, ComicsReader } from "../../modules/comics/services/comicsReader";
import { type ComicsWrite, ComicsWriter } from "../../modules/comics/services/comicsWriter";
import type { AddProvider } from "../../modules/add/exports";
import { ComicDetailModal, type ComicDetailActions, type ComicDetailSettings, type ComicDetailWrite } from "../../modules/comics/ui/ComicDetailModal";
import { ComicEditModal } from "../../modules/comics/ui/ComicEditModal";
import type { ComicFormSettings } from "../../modules/comics/ui/ComicForm";
import type { ComicEntry } from "../../modules/comics/domain/model";
import { shownAuthor } from "../../modules/comics/domain/shown";
import { type ComicGapField, comicGaps } from "../../modules/comics/domain/gaps";
import { comicIdsOf, comicSourceKeys, leadSourceKey } from "../../modules/comics/domain/sourceKey";
import type { ComicGateway } from "../../modules/comics/services/ComicGateway";
import type { ComicRefreshService } from "../../modules/comics/services/ComicRefreshService";
import type { ComicSourceCache } from "../../modules/comics/services/ComicSourceCache";
import { type ComicAddSettings, type ComicAddSources, createComicsAddProvider } from "../../modules/comics/ui/comicsAddProvider";
import { type ComicsOpeners, type ComicsTabSettings, type ComicTabSources, comicsBulk, comicsTabSpec } from "../../modules/comics/ui/comicsTab";
import { renderComicSources } from "../../modules/comics/ui/detailSources";
import type { SettingsRead } from "../../modules/settings/exports";
import { t } from "../../shared/i18n";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { Notify } from "../../shared/storage/storageTypes";
import { confirmBulkDelete, type OwnerHost, wireOwner } from "./owners";
import type { RefreshOwner } from "./refreshAllAction";
import type { SettingsWiring } from "./settings";

export interface ComicsWiring {
    reader: ComicsReader;
    writer: ComicsWriter;
}

/** Builds and starts the comics reader and writer; see `wireOwner`. */
export function wireComics(plugin: OwnerHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): ComicsWiring {
    return wireOwner(plugin, settings, notify, { Reader: ComicsReader, Writer: ComicsWriter });
}

const isPhone = (): boolean => Platform.isPhone;

/** The comics' side of the add dialog, on the reader, the writer and the sources. */
export function comicsAddProvider(comics: ComicsWiring, settings: SettingsRead<ComicAddSettings>, sources: ComicAddSources): AddProvider {
    return createComicsAddProvider({ entries: comics.reader, writer: comics.writer, settings, sources, isPhone });
}

/** What the tab and the detail view take from the comics' sources. */
export interface ComicViewSources {
    cache: Pick<ComicSourceCache, "get" | "onChange">;
    refresh: Pick<ComicRefreshService, "queueCover" | "refreshCover" | "refreshDue" | "refreshEntry">;
}

/** The tab's view of the sources: authors from the cache by the comic's first key, covers and the card's refresh. */
export function comicTabSources(sources: ComicViewSources): ComicTabSources {
    const dataOf = (e: ComicEntry) => {
        const key = leadSourceKey(e);
        return key ? sources.cache.get(key) : undefined;
    };
    return {
        authorOf: (e) => shownAuthor(e, dataOf(e)),
        queueCover: (id) => sources.refresh.queueCover(id),
        refreshCover: (id) => sources.refresh.refreshCover(id),
        onChange: (cb) => sources.cache.onChange(() => cb()),
    };
}

/** The comics as "Refresh all titles" and the missing data runs see them; gaps from the cache's last checks and the Comic Vine key. */
export function comicsBulkOwner(
    entries: Pick<ComicsRead, "list">,
    refresh: Pick<ComicRefreshService, "refreshEntry">,
    cache: Pick<ComicSourceCache, "prune" | "lastResult">,
    gateway: Pick<ComicGateway, "hasKey">,
): RefreshOwner {
    const checks = { lastResult: (key: string, field: ComicGapField) => cache.lastResult(key, field) };
    return {
        ids: () => entries.list().map((e) => e.id),
        idsWithSource: () => entries.list().flatMap((e) => (leadSourceKey(e) ? [e.id] : [])),
        gaps: () => {
            const keys = { comicvine: gateway.hasKey() };
            return entries.list().flatMap((e) => comicGaps(e, checks, keys));
        },
        refreshEntry: (id) => refresh.refreshEntry(id),
        prune: () => cache.prune(new Set(entries.list().flatMap((e) => comicSourceKeys(comicIdsOf(e))))),
    };
}

/** The detail view's sources section, the authors and the publisher from the cache, and its redraw when the cache changes. */
export function detailSources(sources: ComicViewSources): Pick<ComicDetailActions, "authorOf" | "publisherOf" | "sources" | "onSourcesChange"> {
    const tab = comicTabSources(sources);
    return {
        authorOf: (e) => tab.authorOf(e),
        publisherOf: (e) => {
            const key = leadSourceKey(e);
            return (key ? sources.cache.get(key)?.publisher : undefined) ?? "";
        },
        sources: { render: (host, current) => renderComicSources(host, current, (id) => sources.refresh.refreshEntry(id)) },
        onSourcesChange: (cb) => tab.onChange(cb),
    };
}

/**
 * Where a card, "+" and the detail view lead: the detail view of a comic with its Edit button and, with `sources`, its
 * sources section (opening it fetches what is due), the edit form from there and from the card menu, and `openAdd`
 * for "+" (none: the tab has no "+"). The favourite toggle saves through the writer. `openNote` opens a note in the
 * editor, false when it is gone. `gaps`, asked each time a detail view opens, gives it the icons of the entry's missing data.
 */
export function comicsOpeners(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove" | "flush" | "nameTaken"> & ComicDetailWrite,
    settings: SettingsRead<ComicsTabSettings & ComicDetailSettings & ComicFormSettings>,
    openNote: (id: string) => boolean,
    openAdd?: () => void,
    sources?: ComicViewSources,
    gaps?: () => DetailGaps | undefined,
): ComicsOpeners {
    const now = (): Date => new Date();
    const confirmLoseVolumes = (name: string): Promise<boolean> =>
        confirmAction(app, { title: t("comics.form.loseVolumes.title"), body: t("comics.form.loseVolumes.body", { name }), confirmLabel: t("comics.form.loseVolumes.button") });
    const openEdit = (id: string): void => new ComicEditModal(app, id, entries, writer, settings, isPhone, confirmLoseVolumes).open();
    const actions: ComicDetailActions = {
        openEdit,
        openNote,
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        remove: (id) => writer.remove(id),
        authorOf: (e) => shownAuthor(e),
        ...(sources ? detailSources(sources) : {}),
    };
    return {
        openDetail: (id) => {
            sources?.refresh.refreshDue(id);
            const shown = gaps?.();
            new ComicDetailModal(app, id, entries, writer, settings, shown ? { ...actions, gaps: shown } : actions, isPhone).open();
        },
        ...(openAdd ? { openAdd } : {}),
        openEdit,
        toggleFavorite: (id) => actions.toggleFavorite(id),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
}

/** The comics' tab of the Hoard view; the selection's delete and status go through the writer after the question. */
export function comicsViewTab(
    app: App,
    entries: ComicsRead,
    writer: Pick<ComicsWrite, "save" | "saveQuiet" | "remove">,
    settings: SettingsRead<ComicsTabSettings>,
    state: ListStateStore,
    openers: ComicsOpeners,
    sources?: ComicViewSources,
    gaps?: ListGaps,
): ViewTab {
    const bulk = comicsBulk(entries, writer, (count, hidden) => confirmBulkDelete(app, count, hidden), () => new Date());
    const tabSources = sources ? comicTabSources(sources) : undefined;
    return {
        id: "comics",
        label: t("app.tabs.comics"),
        icon: "book-open",
        mount: (host) => new ListTab(host, { ...comicsTabSpec(entries, settings, openers, state, bulk, tabSources), ...(gaps ? { gaps } : {}) }, isPhone),
    };
}
