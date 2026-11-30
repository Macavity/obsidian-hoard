import type { Compare, SortChoice } from "../../../shared/listing/listOrder";
import { READING_SORT_KEYS, readingComparator, type ReadingProgress } from "../../../shared/listing/readingOrder";
import { BOOK_STATUSES, type BookEntry } from "./model";
import { percentOf } from "../../../shared/domain/progress";
import { bookProgress } from "./progress";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const BOOK_SORT_KEYS = READING_SORT_KEYS;

const PROGRESS: ReadingProgress<BookEntry> = {
    unknown: (e) => e.totalPages <= 0,
    percent: (e) => percentOf(bookProgress(e)),
};

/**
 * The order of a sort choice; the second criterion only breaks ties, an unknown key orders nothing. `authorOf` gives
 * the authors shown (the note's own, or the source's); by default the note's.
 */
export function bookComparator(choice: SortChoice, today: string, authorOf: (e: BookEntry) => readonly string[] = (e) => e.author): Compare<BookEntry> {
    return readingComparator(BOOK_STATUSES, PROGRESS, choice, today, authorOf);
}
