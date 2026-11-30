// A comic refresh the user asked for: the cover from the card menu, all source data from the detail view. One notice
// per result; the busy state of the detail's button survives a repaint.

import { noticedRefresh } from "../../../design-system/refreshRun";
import type { TranslationKey } from "../../../shared/i18n";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { ComicRefreshOutcome } from "../services/ComicRefreshService";

const COVER: Record<ComicRefreshOutcome, TranslationKey> = {
    found: "comics.refresh.coverFound",
    notfound: "comics.refresh.coverNotFound",
    failed: "detail.refresh.failed",
    nokey: "detail.refresh.nokey",
    noid: "comics.refresh.noid",
};

const ENTRY: Record<EntryRefreshOutcome, TranslationKey> = {
    done: "comics.refresh.done",
    noid: "comics.refresh.noid",
    notfound: "comics.refresh.notFound",
    nokey: "detail.refresh.nokey",
    failed: "detail.refresh.failed",
    unsaved: "comics.refresh.unsaved",
    // only a bulk run reports `error` (a throw); here a throw falls back to `failed` in `runWithNotice`
    error: "detail.refresh.failed",
};

/** "Refresh cover" of a card: replaces the cover, and says how it went. */
export const coverRefresh = noticedRefresh("comic-cover", COVER, "failed");

/** The detail's refresh: everything the sources have for the comic, and how it went. */
export const sourcesRefresh = noticedRefresh("comic-sources", ENTRY, "failed");
