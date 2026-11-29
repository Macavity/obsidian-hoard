// A comic refresh the user asked for: the cover from the card menu, all source data from the detail view. One notice
// per result; the busy state of the detail's button survives a repaint.

import { isRunning, runWithNotice } from "../../../design-system/refreshRun";
import { t, type TranslationKey } from "../../../shared/i18n";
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

const coverKey = (id: string): string => `${id}\ncomic-cover`;
const entryKey = (id: string): string => `${id}\ncomic-sources`;

/** "Refresh cover" of a card: replaces the cover, and says how it went. */
export function refreshCoverWithNotice(id: string, run: () => Promise<ComicRefreshOutcome>): Promise<ComicRefreshOutcome> {
    return runWithNotice(coverKey(id), run, "failed", (outcome) => t(COVER[outcome]));
}

/** True while the source data of comic `id` is refreshed on request. */
export function isRefreshingSources(id: string): boolean {
    return isRunning(entryKey(id));
}

/** The detail's refresh: everything the sources have for the comic, and how it went. */
export function refreshSourcesWithNotice(id: string, run: () => Promise<EntryRefreshOutcome>): Promise<EntryRefreshOutcome> {
    return runWithNotice(entryKey(id), run, "failed", (outcome) => t(ENTRY[outcome]));
}
