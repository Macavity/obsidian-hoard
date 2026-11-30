import { withChanged } from "../../../shared/util/changedKeys";
import type { BookEntry } from "./model";
import type { BookDraft } from "./newBook";
import { boundedPages } from "./progress";
import { withReleaseDate } from "./release";

/** The draft the edit form starts from: the entry as it is. An unknown status is kept as written. */
export function draftOf(e: BookEntry): BookDraft {
    return {
        name: e.name,
        author: [...e.author],
        category: [...e.category],
        platform: [...e.platform],
        status: e.status,
        rating: e.rating,
        pagesRead: e.pagesRead,
        totalPages: e.totalPages,
        cover: e.cover,
        url: e.url,
        dateStarted: e.dateStarted,
        releaseDate: e.releaseDate,
        isbn: e.isbn,
        openLibraryId: e.openLibraryId,
        totalsLocked: e.totalsLocked,
    };
}

const DRAFT_KEYS: readonly (keyof BookDraft)[] = ["name", "author", "category", "platform", "status", "rating", "pagesRead", "totalPages", "cover", "url", "dateStarted", "releaseDate", "isbn", "openLibraryId", "totalsLocked"];

/**
 * The draft an edit applies: only the fields the user changed since the form opened with `opened`, everything else
 * as `before` holds it now, so a change made elsewhere meanwhile (a source refresh, a sync) stays.
 */
export function changedOnly(before: BookEntry, opened: BookDraft, draft: BookDraft): BookDraft {
    return withChanged(draftOf(before), opened, draft, DRAFT_KEYS);
}

/**
 * The entry after an edit, applied to `before` (the entry as it is when the save runs): the fields of the draft
 * replace theirs, everything the form does not show stays. A release date that changed to a future one sets
 * To be released (the date wins over a status picked in the same edit); one that did not change never touches the status.
 */
export function applyEdit(before: BookEntry, draft: BookDraft, today: string): BookEntry {
    const edited: BookEntry = {
        ...before,
        name: draft.name,
        author: draft.author,
        category: draft.category,
        platform: draft.platform,
        status: draft.status,
        rating: draft.rating,
        cover: draft.cover,
        url: draft.url,
        dateStarted: draft.dateStarted,
        isbn: draft.isbn,
        openLibraryId: draft.openLibraryId,
        pagesRead: boundedPages(draft.pagesRead, draft.totalPages),
        totalPages: draft.totalPages,
        totalsLocked: draft.totalsLocked,
    };
    return draft.releaseDate === before.releaseDate ? edited : withReleaseDate(edited, draft.releaseDate, today);
}
