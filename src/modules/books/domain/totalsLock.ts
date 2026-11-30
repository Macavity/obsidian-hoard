/** When an edit deliberately deviates from the source's page total, so the book should keep its own (`Totals Locked`). */

import type { BookEntry } from "./model";
import type { BookDraft } from "./newBook";
import type { BookSourceData } from "./sourceData";

/** True when a new book starts below the page total the source knows. */
export function draftDeviates(draft: Pick<BookDraft, "totalPages">, data: Pick<BookSourceData, "pages"> | null): boolean {
    return data !== null && draft.totalPages < data.pages;
}

/** True when an edit lowers the page total. */
export function editLowersTotal(before: BookEntry, draft: Pick<BookDraft, "totalPages">): boolean {
    return draft.totalPages < before.totalPages;
}
