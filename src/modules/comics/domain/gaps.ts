/** Classifies what a comic still misses from its sources. */

import { gapOf, reasonOf, type EntryGap, type GapKind, type GapLookup, type GapReason } from "../../../shared/domain/gaps";
import type { ComicEntry } from "./model";
import { comicIdsOf, leadSourceKey } from "./sourceKey";

/** The check fields the comics keep per entry. */
export type ComicGapField = "cover" | "totals";

/** True when the comic has volumes or a chapter total. */
export function hasTotals(entry: Pick<ComicEntry, "volumes" | "totalChapters">): boolean {
    return entry.volumes.length > 0 || entry.totalChapters > 0;
}

/** Comic Vine can stand in for a comic the first source knew nothing of. */
function notFoundReason(entry: ComicEntry, comicvineKey: boolean): GapReason {
    if (!comicIdsOf(entry).comicVineId) return { kind: "id", source: "comicvine" };
    return comicvineKey ? { kind: "manual" } : { kind: "key", source: "comicvine" };
}

/** The gaps of a comic with a source id, at most one per kind; none without one. */
export function comicGaps(entry: ComicEntry, cache: GapLookup<ComicGapField>, keys: { comicvine: boolean }): EntryGap[] {
    const key = leadSourceKey(entry);
    if (key === null) return [];
    const gaps: EntryGap[] = [];
    const add = (kind: GapKind, field: ComicGapField): void => {
        const reason = reasonOf(cache.lastResult(key, field), "comicvine", () => notFoundReason(entry, keys.comicvine));
        gaps.push(gapOf(entry.id, kind, reason));
    };
    if (!entry.cover) add("cover", "cover");
    if (!entry.totalsLocked && !hasTotals(entry)) add("totals", "totals");
    return gaps;
}
