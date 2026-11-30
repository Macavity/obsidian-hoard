/** The entry model of the books: one note each in one folder, progress in pages. */

import type { EntryBase } from "../../../shared/domain/entry";
import type { TypeFolder } from "../../../shared/storage/VaultLayout";

/** The one folder of the books. */
export const BOOK_FOLDER = "Books" satisfies TypeFolder;

/** Also the fixed order of status sorting and the By status shelf. */
export const BOOK_STATUSES = ["Reading", "Plan to read", "Completed", "To be released", "Dropped"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

/** To be released is set once by a future release date, never picked by hand. */
export const PICKABLE_BOOK_STATUSES: readonly BookStatus[] = BOOK_STATUSES.filter((s) => s !== "To be released");

export const isBookStatus = (s: string): s is BookStatus => BOOK_STATUSES.some((known) => known === s);

export interface BookEntry extends EntryBase {
    /** Only what the user wrote; the source's author lives in the cache. */
    author: string[];
    /** Digits only, no hyphens or spaces; '' = none. */
    isbn: string;
    /** An Open Library work id (`OL…W`), '' = none. */
    openLibraryId: string;
    pagesRead: number;
    /** 0 = unknown. */
    totalPages: number;
    /** The user keeps the page total as it is: no source changes it, also while it is 0. */
    totalsLocked: boolean;
    /** ISO timestamp of the last page update or switch to Completed; '' = never. */
    lastRead: string;
}
