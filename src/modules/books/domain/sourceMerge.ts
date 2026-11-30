import type { BookEntry } from "./model";
import type { BookSourceData } from "./sourceData";
import { WORK_ID } from "./sourceKey";

/**
 * The note's fields after a source refresh, only ever additive: the work id and link when the note has none, the
 * cover when it has none, the page total only while it is unknown. Nothing is lowered, emptied or replaced, and the
 * read progress stays. With `Totals Locked` the page total stays as the user keeps it, also while 0. The id comes
 * from the cache key the data was fetched under, so it is a separate argument.
 */
export function adoptSource(e: BookEntry, data: BookSourceData, openLibraryId = ""): BookEntry {
    return {
        ...e,
        openLibraryId: WORK_ID.test(e.openLibraryId) || !openLibraryId ? e.openLibraryId : openLibraryId,
        url: e.url || data.url,
        cover: e.cover || data.coverUrl,
        totalPages: e.totalsLocked || e.totalPages > 0 ? e.totalPages : data.pages,
    };
}
