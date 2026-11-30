// A book refresh the user asked for: the cover from the card menu, all source data from the detail view. One notice
// per result; the busy state of the detail's button survives a repaint.

import { noticedRefresh } from "../../../design-system/refreshRun";
import type { TranslationKey } from "../../../shared/i18n";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { BookRefreshOutcome } from "../services/BookRefreshService";

const COVER: Record<BookRefreshOutcome, TranslationKey> = {
    found: "books.refresh.coverFound",
    notfound: "books.refresh.coverNotFound",
    failed: "detail.refresh.failed",
    noid: "books.refresh.noid",
};

const ENTRY: Record<EntryRefreshOutcome, TranslationKey> = {
    done: "books.refresh.done",
    noid: "books.refresh.noid",
    notfound: "books.refresh.notFound",
    nokey: "detail.refresh.nokey",
    failed: "detail.refresh.failed",
    unsaved: "books.refresh.unsaved",
    // only a bulk run reports `error` (a throw); here a throw falls back to `failed` in `runWithNotice`
    error: "detail.refresh.failed",
};

/** "Refresh cover" of a card: replaces the cover, and says how it went. */
export const coverRefresh = noticedRefresh("book-cover", COVER, "failed");

/** The detail's refresh: everything the source has for the book, and how it went. */
export const sourcesRefresh = noticedRefresh("book-sources", ENTRY, "failed");
