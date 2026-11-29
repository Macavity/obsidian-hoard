import { type App, Platform } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { toggleFavorite } from "../../design-system/favoriteToggle";
import { ListTab } from "../../design-system/ListTab";
import { openSearchHelp } from "../../design-system/SearchHelpModal";
import { openShelfCustomize } from "../../design-system/ShelfCustomizeModal";
import type { ViewTab } from "../../design-system/ViewTabs";
import type { AddProvider } from "../../modules/add/exports";
import type { BookEntry } from "../../modules/books/domain/model";
import { shownAuthor } from "../../modules/books/domain/shown";
import { bookSourceKey } from "../../modules/books/domain/sourceKey";
import type { BookRefreshService } from "../../modules/books/services/BookRefreshService";
import type { BookSourceCache } from "../../modules/books/services/BookSourceCache";
import { type BooksRead, BooksReader } from "../../modules/books/services/booksReader";
import { type BooksWrite, BooksWriter } from "../../modules/books/services/booksWriter";
import { BookDetailModal, type BookDetailActions, type BookDetailSettings, type BookDetailWrite } from "../../modules/books/ui/BookDetailModal";
import { BookEditModal } from "../../modules/books/ui/BookEditModal";
import type { BookFormSettings } from "../../modules/books/ui/BookForm";
import { type BookAddSettings, type BookAddSources, createBooksAddProvider } from "../../modules/books/ui/booksAddProvider";
import { type BooksOpeners, type BooksTabSettings, type BookTabSources, booksBulk, booksTabSpec } from "../../modules/books/ui/booksTab";
import { renderBookSources } from "../../modules/books/ui/detailSources";
import type { SettingsRead } from "../../modules/settings/exports";
import { t } from "../../shared/i18n";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { Notify } from "../../shared/storage/storageTypes";
import { confirmBulkDelete, type OwnerHost, wireOwner } from "./owners";
import type { RefreshOwner } from "./refreshAllAction";
import type { SettingsWiring } from "./settings";

export interface BooksWiring {
    reader: BooksReader;
    writer: BooksWriter;
}

/** Builds and starts the books reader and writer; see `wireOwner`. */
export function wireBooks(plugin: OwnerHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): BooksWiring {
    return wireOwner(plugin, settings, notify, { Reader: BooksReader, Writer: BooksWriter });
}

const isPhone = (): boolean => Platform.isPhone;

/** The books' side of the add dialog, on the reader, the writer and the sources. */
export function booksAddProvider(books: BooksWiring, settings: SettingsRead<BookAddSettings>, sources: BookAddSources): AddProvider {
    return createBooksAddProvider({ entries: books.reader, writer: books.writer, settings, sources, isPhone });
}

/** What the tab and the detail view take from the books' sources. */
export interface BookViewSources {
    cache: Pick<BookSourceCache, "get" | "onChange">;
    refresh: Pick<BookRefreshService, "queueCover" | "refreshCover" | "refreshDue" | "refreshEntry">;
}

/** The tab's view of the sources: authors from the cache by the book's work id, covers and the card's refresh. */
export function bookTabSources(sources: BookViewSources): BookTabSources {
    const dataOf = (e: BookEntry) => {
        const key = bookSourceKey(e);
        return key ? sources.cache.get(key) : undefined;
    };
    return {
        authorOf: (e) => shownAuthor(e, dataOf(e)),
        queueCover: (id) => sources.refresh.queueCover(id),
        refreshCover: (id) => sources.refresh.refreshCover(id),
        onChange: (cb) => sources.cache.onChange(() => cb()),
    };
}

/** A book Open Library can be asked about: one with a work id or an ISBN. */
const hasSource = (e: BookEntry): boolean => bookSourceKey(e) !== null || e.isbn !== "";

/** The cache keys a book uses: its work id's, and the retry state of its ISBN while it has no work id. */
function bookCacheKeys(e: BookEntry): string[] {
    const key = bookSourceKey(e);
    if (key) return [key];
    return e.isbn ? [`isbn:${e.isbn}`] : [];
}

/** The books as "Refresh all titles" and "Fetch missing source data" see them. */
export function booksBulkOwner(
    entries: Pick<BooksRead, "list">,
    refresh: Pick<BookRefreshService, "refreshEntry">,
    cache: Pick<BookSourceCache, "prune">,
): RefreshOwner {
    return {
        ids: () => entries.list().map((e) => e.id),
        idsWithSource: () => entries.list().flatMap((e) => (hasSource(e) ? [e.id] : [])),
        // Adoption can only raise an unknown page total.
        idsMissingTotals: () => entries.list().flatMap((e) => (hasSource(e) && e.totalPages === 0 ? [e.id] : [])),
        refreshEntry: (id) => refresh.refreshEntry(id),
        prune: () => cache.prune(new Set(entries.list().flatMap(bookCacheKeys))),
    };
}

/** The detail view's sources section, the authors from the cache, and its redraw when the cache changes. */
export function bookDetailSources(sources: BookViewSources): Pick<BookDetailActions, "authorOf" | "sources" | "onSourcesChange"> {
    const tab = bookTabSources(sources);
    return {
        authorOf: (e) => tab.authorOf(e),
        sources: { render: (host, current) => renderBookSources(host, current, (id) => sources.refresh.refreshEntry(id)) },
        onSourcesChange: (cb) => tab.onChange(cb),
    };
}

/**
 * Where a card, "+" and the detail view lead: the detail view of a book with its Edit button and, with `sources`, its
 * sources section (opening it fetches what is due), the edit form from there and from the card menu, and `openAdd`
 * for "+" (none: the tab has no "+"). The favourite toggle saves through the writer. `openNote` opens a note in the
 * editor, false when it is gone.
 */
export function booksOpeners(
    app: App,
    entries: BooksRead,
    writer: Pick<BooksWrite, "save" | "saveQuiet" | "remove" | "flush" | "nameTaken"> & BookDetailWrite,
    settings: SettingsRead<BooksTabSettings & BookDetailSettings & BookFormSettings>,
    openNote: (id: string) => boolean,
    openAdd?: () => void,
    sources?: BookViewSources,
): BooksOpeners {
    const now = (): Date => new Date();
    const openEdit = (id: string): void => new BookEditModal(app, id, entries, writer, settings, isPhone).open();
    const actions: BookDetailActions = {
        openEdit,
        openNote,
        toggleFavorite: (id) => toggleFavorite(id, entries, writer, now),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        remove: (id) => writer.remove(id),
        authorOf: (e) => shownAuthor(e),
        ...(sources ? bookDetailSources(sources) : {}),
    };
    return {
        openDetail: (id) => {
            sources?.refresh.refreshDue(id);
            new BookDetailModal(app, id, entries, writer, settings, actions, isPhone).open();
        },
        ...(openAdd ? { openAdd } : {}),
        openEdit,
        toggleFavorite: (id) => actions.toggleFavorite(id),
        openSearchHelp: (texts, fields) => openSearchHelp(app, texts, fields),
        openShelfCustomize: (opts) => openShelfCustomize(app, opts),
    };
}

/** The books' tab of the Hoard view; the selection's delete and status go through the writer after the question. */
export function booksViewTab(
    app: App,
    entries: BooksRead,
    writer: Pick<BooksWrite, "save" | "saveQuiet" | "remove">,
    settings: SettingsRead<BooksTabSettings>,
    state: ListStateStore,
    openers: BooksOpeners,
    sources?: BookViewSources,
): ViewTab {
    const bulk = booksBulk(entries, writer, (count, hidden) => confirmBulkDelete(app, count, hidden), () => new Date());
    const tabSources = sources ? bookTabSources(sources) : undefined;
    return {
        id: "books",
        label: t("app.tabs.books"),
        icon: "book",
        mount: (host) => new ListTab(host, booksTabSpec(entries, settings, openers, state, bulk, tabSources), isPhone),
    };
}
