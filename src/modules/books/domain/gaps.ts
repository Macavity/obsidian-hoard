/** Classifies what a book still misses from Open Library. */

import { entryGaps, type EntryGap, type GapKind, type GapLookup, type GapReason } from "../../../shared/domain/gaps";
import type { BookEntry } from "./model";
import { bookCheckKey, workIdOf } from "./sourceKey";

/** The check fields the books keep per entry; `totals` is the page total. */
export type BookGapField = "cover" | "totals";

/** Open Library knew nothing of the book: a book known only by its ISBN may be found by its work id, else it is the user's hand. */
function notFoundReason(entry: BookEntry): GapReason {
    return workIdOf(entry) ? { kind: "manual" } : { kind: "id", source: "openlibrary" };
}

/** The gaps of a book with a work id or an ISBN, at most one per kind; none without either. Open Library needs no key. */
export function bookGaps(entry: BookEntry, cache: GapLookup<BookGapField>): EntryGap[] {
    const key = bookCheckKey(entry);
    if (key === null) return [];
    const missing: [GapKind, BookGapField][] = [];
    if (!entry.cover) missing.push(["cover", "cover"]);
    if (!entry.totalsLocked && entry.totalPages === 0) missing.push(["totals", "totals"]);
    return entryGaps(entry.id, key, cache, missing, "openlibrary", () => notFoundReason(entry));
}
