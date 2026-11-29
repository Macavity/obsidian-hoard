// The books tab: the reading tab of the design system with the books' cards, rows, filters, sorting, shelves and texts.

import type { ListBulk } from "../../../design-system/listBulk";
import type { ListTabSpec } from "../../../design-system/ListTab";
import { noSources, type ReadingOpeners, readingTabSpec, type ReadingTabSources, statusBulk } from "../../../design-system/ReadingTab";
import { type ReadingRow, renderReadingCell } from "../../../design-system/ReadingRows";
import { t, type TranslationKey } from "../../../shared/i18n";
import type { BulkEntries } from "../../../shared/services/bulkActions";
import type { ReadonlySettings, SettingsRead } from "../../settings/exports";
import { BOOK_SHELVES } from "../domain/listConfig";
import { bookSearchFields, matchedBooks } from "../domain/listSearch";
import { BOOK_SORT_KEYS, bookComparator } from "../domain/listSort";
import type { BookEntry } from "../domain/model";
import type { BookRefreshOutcome } from "../services/BookRefreshService";
import { bookColorsOf, toBookCard } from "./cardModel";
import { bookFilterSections } from "./filterModel";
import { coverRefresh } from "./refreshAction";
import { bookColumns, toBookRow } from "./rowModel";
import { bookStatuses } from "./statuses";
import { booksTabTexts } from "./tabTexts";

/** The settings the books tab reads; the books share the comics' status colours (same status names). */
export type BooksTabSettings = Pick<ReadonlySettings, "comicStatusColors" | "typeColors" | "ratingTiers" | "cardSize" | "cardSizePhone" | "cardTextStyle">;

/** Where a card, a row and the toolbar lead; the wiring binds the dialogs to the app. */
export type BooksOpeners = ReadingOpeners;

/** What the tab takes from the sources: the authors shown, covers for cards in view, the card's cover refresh. */
export type BookTabSources = ReadingTabSources<BookEntry, BookRefreshOutcome>;

/** The selection's delete and status; see `statusBulk`. */
export function booksBulk(read: BulkEntries<BookEntry>["read"], writer: BulkEntries<BookEntry>["writer"] & { remove(id: string): Promise<void> }, confirmDelete: ListBulk["confirmDelete"], now: () => Date): ListBulk {
    return statusBulk(bookStatuses, read, writer, confirmDelete, now);
}

/** The books' list tab; `sources` gives the authors shown and fetches covers. */
export function booksTabSpec(
    entries: ListTabSpec<BookEntry, ReadingRow>["entries"],
    settings: SettingsRead<BooksTabSettings>,
    openers: BooksOpeners,
    state: ListTabSpec<BookEntry, ReadingRow>["state"],
    bulk: ListBulk,
    sources: BookTabSources = noSources("noid"),
): ListTabSpec<BookEntry, ReadingRow> {
    return readingTabSpec({
        entries, state, settings, openers, bulk, sources,
        statuses: bookStatuses,
        shelves: BOOK_SHELVES,
        search: matchedBooks,
        sortKeys: BOOK_SORT_KEYS.map((k) => ({ id: k.id, label: t(`books.sort.keys.${k.id}` as TranslationKey), defaultDir: k.defaultDir })),
        comparator: bookComparator,
        searchFields: bookSearchFields,
        filters: bookFilterSections,
        card: (e, authorOf) => toBookCard(e, authorOf, bookColorsOf(settings.get())),
        row: (e, card, authorOf) => toBookRow(e, card, authorOf, settings.get().comicStatusColors, settings.get().ratingTiers),
        columns: bookColumns,
        renderCell: renderReadingCell,
        emptyIcon: "book",
        coverNotice: coverRefresh,
        texts: { tab: booksTabTexts(), refreshCover: t("books.card.refreshCover"), searches: t("books.searchHelp.searches") },
    });
}
