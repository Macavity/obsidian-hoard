/** Classifies what an entry of the watchlist still misses from its sources. */

import type { ApiCheckResult } from "../../../shared/api/lookup";
import { gapOf, reasonOf, type EntryGap, type GapKind, type GapLookup, type GapReason } from "../../../shared/domain/gaps";
import type { Season, WatchEntry } from "./model";
import { idsOf, sourceKeyOf } from "./sourceKey";

/** The check fields the watchlist keeps per entry. */
export type WatchGapField = "poster" | "seasons" | "seasonDates";

/** True when some season other than the last lacks a release date. */
export function undatedSeasons(seasons: readonly Season[]): boolean {
    return seasons.slice(0, -1).some((s) => !s.releaseDate);
}

/** Missing dates; the newest season alone lacking one after the sources were asked is probably not announced yet. */
function missesSeasonDates(seasons: readonly Season[], result: ApiCheckResult | undefined): boolean {
    if (undatedSeasons(seasons)) return true;
    const newest = seasons.at(-1);
    const newestUndated = newest !== undefined && !newest.releaseDate;
    return newestUndated && result !== "ok" && result !== "notfound";
}

/** TMDB can stand in for a film or series the first source knew nothing of; anime has only Tenrai. */
function notFoundReason(entry: WatchEntry, tmdbKey: boolean): GapReason {
    if (entry.type === "Anime") return { kind: "manual" };
    if (!idsOf(entry).tmdbId) return { kind: "id", source: "tmdb" };
    return tmdbKey ? { kind: "manual" } : { kind: "key", source: "tmdb" };
}

/** The gaps of an entry with a source id, at most one per kind; none without one. */
export function watchGaps(entry: WatchEntry, cache: GapLookup<WatchGapField>, keys: { tmdb: boolean }): EntryGap[] {
    const key = sourceKeyOf(entry);
    if (key === null) return [];
    const gaps: EntryGap[] = [];
    const add = (kind: GapKind, field: WatchGapField): void => {
        const result = cache.lastResult(key, field);
        const reason = reasonOf(result, "tmdb", () => notFoundReason(entry, keys.tmdb));
        gaps.push(gapOf(entry.id, kind, reason));
    };
    if (!entry.cover) add("cover", "poster");
    if (entry.type !== "Movie" && !entry.seasonsLocked && entry.seasons.length === 0) add("totals", "seasons");
    if (missesSeasonDates(entry.seasons, cache.lastResult(key, "seasonDates"))) add("seasonDates", "seasonDates");
    return gaps;
}
