// The books tab: the list tab of the design system with the books' cards, rows, filters, sorting, shelves and texts.
// Its own parts are the authors from the source cache, the covers fetched for cards in view and "Refresh cover".

import { askForMissingCover, cardSizeOf } from "../../../design-system/CardsView";
import type { ListBulk } from "../../../design-system/listBulk";
import type { ListTabSpec, Subscribe } from "../../../design-system/ListTab";
import type { CardMenuItem, CardModel } from "../../../design-system/PosterCard";
import type { SearchHelpField, SearchHelpTexts } from "../../../design-system/SearchHelpModal";
import type { ShelfCustomizeOptions } from "../../../design-system/ShelfCustomizeModal";
import { t, type TranslationKey } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { searchHelpTexts } from "../../../shared/i18n/listChrome";
import { withTitleTie } from "../../../shared/listing/listOrder";
import { type BulkEntries, changeMany, removeMany } from "../../../shared/services/bulkActions";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { BOOK_SHELVES } from "../domain/listConfig";
import { bookSearchFields, matchedBooks } from "../domain/listSearch";
import { BOOK_SORT_KEYS, bookComparator } from "../domain/listSort";
import { type BookEntry, isBookStatus, PICKABLE_BOOK_STATUSES } from "../domain/model";
import { changeStatus } from "../domain/progress";
import { shownAuthor } from "../domain/shown";
import type { BookRefreshOutcome } from "../services/BookRefreshService";
import { type BookCardColors, toBookCard } from "./cardModel";
import { bookFilterSections } from "./filterModel";
import { refreshCoverWithNotice } from "./refreshAction";
import { type BookRow, bookColumns, renderBookCell, toBookRow } from "./rowModel";
import { booksTabTexts } from "./tabTexts";

/** The settings the books tab reads; the books share the comics' status colours (same status names). */
export type BooksTabSettings = Pick<ReadonlySettings, "comicStatusColors" | "typeColors" | "ratingTiers" | "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export interface BooksOpeners {
    openDetail(id: string): void;
    /** Undefined: the tab has no "+". */
    openAdd?: () => void;
    /** Undefined: the card menu has no Edit. */
    openEdit?: (id: string) => void;
    /** Flips the favourite of the book; a failed save shows a notice. */
    toggleFavorite(id: string): void;
    openSearchHelp(texts: SearchHelpTexts, fields: readonly SearchHelpField[]): void;
    openShelfCustomize(opts: ShelfCustomizeOptions): void;
}

/** What the tab takes from the sources: the authors shown, covers for cards in view, the card's cover refresh. */
export interface BookTabSources {
    /** The authors shown: the note's, else the cached ones; for cards, rows, search and sorting alike. */
    authorOf(e: BookEntry): readonly string[];
    /** A card without a cover became visible. */
    queueCover(id: string): void;
    refreshCover(id: string): Promise<BookRefreshOutcome>;
    /** Changes of the source data: the tab redraws. */
    onChange: Subscribe;
}

/** Without sources: the note's authors, no fetching. */
const NO_SOURCES: BookTabSources = {
    authorOf: (e) => shownAuthor(e),
    queueCover: () => undefined,
    refreshCover: () => Promise.resolve("noid"),
    onChange: () => () => undefined,
};

/** The searched fields as the help dialog lists them. */
function searchHelpFields(authorOf: (e: BookEntry) => readonly string[]): SearchHelpField[] {
    return bookSearchFields(authorOf).map((f) => ({ name: f.name, text: f.text !== undefined, number: f.number !== undefined }));
}

/** Edit while there is an edit form, the favourite toggle, then the cover refresh with its notice. */
function cardMenu(model: CardModel, openers: BooksOpeners, sources: BookTabSources): CardMenuItem[] {
    const { openEdit } = openers;
    const edit: CardMenuItem[] = openEdit ? [{ label: t("list.card.edit"), run: (id) => openEdit(id) }] : [];
    return [
        ...edit,
        // the corner heart marks a favourite, so the card model says which toggle to offer
        { label: t(model.corner ? "list.card.removeFavorite" : "list.card.addFavorite"), run: (id) => openers.toggleFavorite(id) },
        { label: t("books.card.refreshCover"), run: (id) => void refreshCoverWithNotice(id, () => sources.refreshCover(id)) },
    ];
}

const colorsOf = (s: BooksTabSettings): BookCardColors => ({ status: s.comicStatusColors, type: s.typeColors.Books });

/**
 * The selection's delete (after `confirmDelete`, notes to the trash) and status, which goes through the same rule as
 * a single status change; a status the books do not know fails as a whole.
 */
export function booksBulk(
    read: BulkEntries<BookEntry>["read"],
    writer: BulkEntries<BookEntry>["writer"] & { remove(id: string): Promise<void> },
    confirmDelete: ListBulk["confirmDelete"],
    now: () => Date,
): ListBulk {
    return {
        confirmDelete,
        remove: (ids) => removeMany(ids, writer),
        setStatus: (ids, status) =>
            isBookStatus(status)
                ? changeMany(ids, (e, at) => changeStatus(e, status, at), { read, writer }, now)
                : Promise.resolve({ done: 0, failed: ids.length, failedIds: [...ids] }),
    };
}

/** The books' list tab; `sources` gives the authors shown and fetches covers. */
export function booksTabSpec(
    entries: ListTabSpec<BookEntry, BookRow>["entries"],
    settings: SettingsRead<BooksTabSettings>,
    openers: BooksOpeners,
    store: ListTabSpec<BookEntry, BookRow>["state"],
    bulk: ListBulk,
    sources: BookTabSources = NO_SOURCES,
): ListTabSpec<BookEntry, BookRow> {
    const authorOf = (e: BookEntry): readonly string[] => sources.authorOf(e);
    const card = (e: BookEntry): CardModel => toBookCard(e, authorOf, colorsOf(settings.get()));
    const { openAdd } = openers;
    return {
        entries,
        state: store,
        shelves: BOOK_SHELVES,
        search: (all, query) => matchedBooks(all, query, authorOf),
        comparator: (sort, today) => withTitleTie(bookComparator(sort, today, authorOf)),
        cards: {
            model: card,
            menu: (model) => cardMenu(model, openers, sources),
            shown: askForMissingCover((id) => sources.queueCover(id)),
            size: (phone) => cardSizeOf(settings.get(), phone),
            emptyIcon: "book",
        },
        rows: {
            model: (e) => toBookRow(e, card(e), authorOf, settings.get().comicStatusColors, settings.get().ratingTiers),
            columns: bookColumns,
            renderCell: renderBookCell,
        },
        filters: bookFilterSections,
        sortKeys: BOOK_SORT_KEYS.map((k) => ({ id: k.id, label: t(`books.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        statuses: PICKABLE_BOOK_STATUSES.map((s) => ({ value: s, label: labelFor("comicStatus", s) })),
        bulk,
        open: {
            detail: (id) => openers.openDetail(id),
            ...(openAdd ? { add: () => openAdd() } : {}),
            searchHelp: () => openers.openSearchHelp(searchHelpTexts(t("books.searchHelp.searches")), searchHelpFields(authorOf)),
            shelfCustomize: (opts) => openers.openShelfCustomize(opts),
        },
        texts: booksTabTexts(),
        redrawOn: [(cb) => settings.onChange(cb), sources.onChange],
        searchOn: [],
    };
}
