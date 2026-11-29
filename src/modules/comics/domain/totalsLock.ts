/** When an edit deliberately deviates from the source's totals, so the comic should keep its own (`Totals Locked`). */

import type { ComicEntry } from "./model";
import type { ComicDraft } from "./newComic";
import type { ComicSourceData } from "./sourceData";
import { trackingMode } from "./progress";

/** True when a new comic starts below what the source knows: fewer volumes in volume mode, or a lower chapter total. */
export function draftDeviates(draft: Pick<ComicDraft, "mode" | "volumeCount" | "totalChapters">, data: Pick<ComicSourceData, "totalVolumes" | "totalChapters"> | null): boolean {
    if (!data) return false;
    if (draft.mode === "volumes" && draft.volumeCount < data.totalVolumes) return true;
    return draft.totalChapters < data.totalChapters;
}

/** True when an edit lowers the chapter total of a comic counted in chapters. */
export function editLowersTotal(before: ComicEntry, draft: Pick<ComicDraft, "mode" | "totalChapters">): boolean {
    return trackingMode(before) === "chapters" && draft.mode === "chapters" && draft.totalChapters < before.totalChapters;
}

/** True when removing a volume locks the totals: at least one volume stays (the last one switches to chapters) and none is locked yet. */
export function removalLocks(e: ComicEntry): boolean {
    return !e.totalsLocked && e.volumes.length > 1;
}
