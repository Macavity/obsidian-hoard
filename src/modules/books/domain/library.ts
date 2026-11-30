import type { BookHit } from "../../../shared/api/bookTypes";
import { titleKey } from "../../../shared/domain/titleKey";
import type { BookEntry } from "./model";
import { bookSourceKey } from "./sourceKey";

/**
 * Whether the books already hold the hit: by work id first, then by an ISBN among the work's, then by exact
 * normalised title (for books added by hand). Never fuzzy, so a sequel is not taken for its predecessor.
 */
export function bookInLibrary(entries: readonly BookEntry[], hit: BookHit): boolean {
    const hitKey = hit.openLibraryId ? `openlibrary:${hit.openLibraryId}` : null;
    const hitTitle = titleKey(hit.title);
    return entries.some(
        (e) =>
            (hitKey !== null && bookSourceKey(e) === hitKey) ||
            (e.isbn !== "" && hit.isbns.includes(e.isbn)) ||
            (hitTitle !== "" && titleKey(e.name) === hitTitle),
    );
}
