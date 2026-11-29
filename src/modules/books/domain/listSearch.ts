import { authoredEntryFields, searchItems, type SearchFieldSpec } from "../../../shared/listing/search";
import type { BookEntry } from "./model";

/** The fields the books search covers; also the field list of the help dialog. `authorOf` gives the authors shown. */
export function bookSearchFields(authorOf: (e: BookEntry) => readonly string[]): SearchFieldSpec<BookEntry>[] {
    // the pages a book has; unknown matches no range
    return authoredEntryFields(authorOf, { name: "pages", number: (e) => (e.totalPages > 0 ? e.totalPages : null) });
}

/** The ids of the books matching `query`, or null when no search is active. */
export function matchedBooks(entries: readonly BookEntry[], query: string, authorOf: (e: BookEntry) => readonly string[]): ReadonlySet<string> | null {
    return searchItems(entries, { id: (e) => e.id, fields: bookSearchFields(authorOf) }, query);
}
