import { toIsoDate } from "../../../shared/domain/date";
import { safeName } from "../../../shared/domain/safeName";
import { BOOK_FOLDER, type BookEntry } from "./model";
import { boundedPages } from "./progress";
import { withReleaseDate } from "./release";

/** What the book form edits: everything an entry made by hand starts with, and what an edit changes. */
export interface BookDraft {
    name: string;
    author: string[];
    category: string[];
    platform: string[];
    /** A known status, or the one an entry already has (an unknown one is kept as written). */
    status: string;
    rating: number;
    pagesRead: number;
    totalPages: number;
    cover: string;
    url: string;
    dateStarted: string;
    releaseDate: string;
    isbn: string;
    openLibraryId: string;
    /** The user keeps the page total as it is. */
    totalsLocked: boolean;
}

/** A blank draft: Plan to read, nothing else. */
export function blankDraft(name: string): BookDraft {
    return {
        name,
        author: [],
        category: [],
        platform: [],
        status: "Plan to read",
        rating: 0,
        pagesRead: 0,
        totalPages: 0,
        cover: "",
        url: "",
        dateStarted: "",
        releaseDate: "",
        isbn: "",
        openLibraryId: "",
        totalsLocked: false,
    };
}

/** A new entry from a draft, with the id `Books/<safe name>`; added and modified are `now`; a future release date makes it To be released. */
export function newBook(draft: BookDraft, now: Date): BookEntry {
    const stamp = now.toISOString();
    const entry: BookEntry = {
        id: `${BOOK_FOLDER}/${safeName(draft.name)}`,
        name: draft.name,
        status: draft.status,
        rating: draft.rating,
        dateStarted: draft.dateStarted,
        dateFinished: "",
        dateAdded: stamp,
        dateModified: stamp,
        releaseDate: draft.releaseDate,
        url: draft.url,
        cover: draft.cover,
        category: draft.category,
        platform: draft.platform,
        favorite: false,
        dateFavorited: "",
        history: [],
        author: draft.author,
        isbn: draft.isbn,
        openLibraryId: draft.openLibraryId,
        pagesRead: boundedPages(draft.pagesRead, draft.totalPages),
        totalPages: draft.totalPages,
        totalsLocked: draft.totalsLocked,
        lastRead: "",
    };
    return withReleaseDate(entry, draft.releaseDate, toIsoDate(now));
}
