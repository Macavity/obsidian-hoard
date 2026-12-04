import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import type { DetailGaps } from "../../design-system/GapIcons";
import type { ListGaps } from "../../design-system/ListTab";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type ComicsRead, ComicsReader } from "../../modules/comics/services/comicsReader";
import { type ComicsWrite, ComicsWriter } from "../../modules/comics/services/comicsWriter";
import { addOwner, type AddOwner } from "../../modules/add/domain/provider";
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
import { type ComicAddSettings, createComicsAddCreator } from "../../modules/comics/ui/comicsAddCreator";
import { createComicsAddFinder } from "../../modules/comics/ui/comicsAddFinder";
import { type ComicsOpeners, type ComicsTabSettings, type ComicTabSources, comicsBulk, comicsTabSpec } from "../../modules/comics/ui/comicsTab";
import { renderComicSources } from "../../modules/comics/ui/detailSources";
import type { SettingsRead } from "../../modules/settings/exports";
import { t } from "../../shared/i18n";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { Notify } from "../../shared/storage/storageTypes";
import { cachedTabSources, detailOpeners, listViewTab } from "./ownerViews";
import { type OwnerHost, wireOwner } from "./owners";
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

/** The sources behind the search, the links and step 2. */
export interface ComicAddSources {
    gateway: Pick<ComicGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<ComicRefreshService, "adopt">;
}

/** The comics' side of the add dialog, on the reader, the writer and the sources. */
export function comicsAddOwner(comics: ComicsWiring, settings: SettingsRead<ComicAddSettings>, sources: ComicAddSources): AddOwner {
    const { gateway, refresh } = sources;
    return addOwner(
        createComicsAddFinder({ entries: comics.reader, gateway }),
        createComicsAddCreator({ entries: comics.reader, writer: comics.writer, settings, gateway, refresh, isPhone }),
    );
}

/** What the tab and the detail view take from the comics' sources. */
export interface ComicViewSources {
    cache: Pick<ComicSourceCache, "get" | "onChange">;
    refresh: Pick<ComicRefreshService, "queueCover" | "refreshCover" | "refreshDue" | "refreshEntry">;
}

/** The tab's view of the sources: authors from the cache by the comic's first key, covers and the card's refresh. */
export function comicTabSources(sources: ComicViewSources): ComicTabSources {
    return cachedTabSources(sources, (e: ComicEntry) => leadSourceKey(e), shownAuthor);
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
    const confirmLoseVolumes = (name: string): Promise<boolean> =>
        confirmAction(app, { title: t("comics.form.loseVolumes.title"), body: t("comics.form.loseVolumes.body", { name }), confirmLabel: t("comics.form.loseVolumes.button") });
    const openEdit = (id: string): void => new ComicEditModal(app, id, entries, writer, settings, isPhone, confirmLoseVolumes).open();
    const show = (id: string, actions: ComicDetailActions): void => new ComicDetailModal(app, id, entries, writer, settings, actions, isPhone).open();
    return detailOpeners(app, { entries, writer, authorOf: (e: ComicEntry) => shownAuthor(e) }, { openEdit, openNote }, show, sources && detailSources(sources), sources, openAdd, gaps);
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
    const tabSources = sources ? comicTabSources(sources) : undefined;
    return listViewTab(
        app,
        { id: "comics", label: t("app.tabs.comics"), icon: "book-open" },
        (confirmDelete, now) => comicsBulk(entries, writer, confirmDelete, now),
        (bulk) => comicsTabSpec(entries, settings, openers, state, bulk, tabSources),
        gaps,
    );
}
