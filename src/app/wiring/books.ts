import { type App, Platform } from "obsidian";
import type { DetailGaps } from "../../design-system/GapIcons";
import type { ListGaps } from "../../design-system/ListTab";
import type { ViewTab } from "../../design-system/ViewTabs";
import { type AddOwner, addOwner } from "../../modules/add/domain/provider";
import type { BookEntry } from "../../modules/books/domain/model";
import { shownAuthor } from "../../modules/books/domain/shown";
import { type BookGapField, bookGaps } from "../../modules/books/domain/gaps";
import { bookCheckKey, bookSourceKey } from "../../modules/books/domain/sourceKey";
import type { BookGateway } from "../../modules/books/services/BookGateway";
import type { BookRefreshService } from "../../modules/books/services/BookRefreshService";
import type { BookSourceCache } from "../../modules/books/services/BookSourceCache";
import { type BooksRead, BooksReader } from "../../modules/books/services/booksReader";
import { type BooksWrite, BooksWriter } from "../../modules/books/services/booksWriter";
import { BookDetailModal, type BookDetailActions, type BookDetailSettings, type BookDetailWrite } from "../../modules/books/ui/BookDetailModal";
import { BookEditModal } from "../../modules/books/ui/BookEditModal";
import type { BookFormSettings } from "../../modules/books/ui/BookForm";
import { type BookAddSettings, createBooksAddCreator } from "../../modules/books/ui/booksAddCreator";
import { createBooksAddFinder } from "../../modules/books/ui/booksAddFinder";
import { type BooksOpeners, type BooksTabSettings, type BookTabSources, booksBulk, booksTabSpec } from "../../modules/books/ui/booksTab";
import { renderBookSources } from "../../modules/books/ui/detailSources";
import type { SettingsRead } from "../../modules/settings/exports";
import { t } from "../../shared/i18n";
import type { ListStateStore } from "../../shared/listing/ListStateStore";
import type { Notify } from "../../shared/storage/storageTypes";
import { cachedTabSources, detailOpeners, listViewTab } from "./ownerViews";
import { type OwnerHost, wireOwner } from "./owners";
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

/** Open Library behind the search, the links and step 2. */
export interface BookAddSources {
    gateway: Pick<BookGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<BookRefreshService, "adopt">;
}

/** The books' side of the add dialog, on the reader, the writer and the sources. */
export function booksAddOwner(books: BooksWiring, settings: SettingsRead<BookAddSettings>, sources: BookAddSources): AddOwner {
    const { gateway, refresh } = sources;
    return addOwner(
        createBooksAddFinder({ entries: books.reader, gateway }),
        createBooksAddCreator({ entries: books.reader, writer: books.writer, settings, gateway, refresh, isPhone }),
    );
}

/** What the tab and the detail view take from the books' sources. */
export interface BookViewSources {
    cache: Pick<BookSourceCache, "get" | "onChange">;
    refresh: Pick<BookRefreshService, "queueCover" | "refreshCover" | "refreshDue" | "refreshEntry">;
}

/** The tab's view of the sources: authors from the cache by the book's work id, covers and the card's refresh. */
export function bookTabSources(sources: BookViewSources): BookTabSources {
    return cachedTabSources(sources, (e: BookEntry) => bookSourceKey(e), shownAuthor);
}

/** The cache keys a book uses: its work id's, or the retry state of its ISBN while it has no work id; none without either. */
const bookCacheKeys = (e: BookEntry): string[] => {
    const key = bookCheckKey(e);
    return key ? [key] : [];
};

/** The books as "Refresh all titles" and the missing data runs see them; gaps from the cache's last checks. */
export function booksBulkOwner(
    entries: Pick<BooksRead, "list">,
    refresh: Pick<BookRefreshService, "refreshEntry">,
    cache: Pick<BookSourceCache, "prune" | "lastResult">,
): RefreshOwner {
    const checks = { lastResult: (key: string, field: BookGapField) => cache.lastResult(key, field) };
    return {
        ids: () => entries.list().map((e) => e.id),
        idsWithSource: () => entries.list().flatMap((e) => (bookCheckKey(e) ? [e.id] : [])),
        gaps: () => entries.list().flatMap((e) => bookGaps(e, checks)),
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
 * editor, false when it is gone. `gaps`, asked each time a detail view opens, gives it the icons of the entry's missing data.
 */
export function booksOpeners(
    app: App,
    entries: BooksRead,
    writer: Pick<BooksWrite, "save" | "saveQuiet" | "remove" | "flush" | "nameTaken"> & BookDetailWrite,
    settings: SettingsRead<BooksTabSettings & BookDetailSettings & BookFormSettings>,
    openNote: (id: string) => boolean,
    openAdd?: () => void,
    sources?: BookViewSources,
    gaps?: () => DetailGaps | undefined,
): BooksOpeners {
    const openEdit = (id: string): void => new BookEditModal(app, id, entries, writer, settings, isPhone).open();
    const show = (id: string, actions: BookDetailActions): void => new BookDetailModal(app, id, entries, writer, settings, actions, isPhone).open();
    return detailOpeners(app, { entries, writer, authorOf: (e: BookEntry) => shownAuthor(e) }, { openEdit, openNote }, show, sources && bookDetailSources(sources), sources, openAdd, gaps);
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
    gaps?: ListGaps,
): ViewTab {
    const tabSources = sources ? bookTabSources(sources) : undefined;
    return listViewTab(
        app,
        { id: "books", label: t("app.tabs.books"), icon: "book" },
        (confirmDelete, now) => booksBulk(entries, writer, confirmDelete, now),
        (bulk) => booksTabSpec(entries, settings, openers, state, bulk, tabSources),
        gaps,
    );
}
