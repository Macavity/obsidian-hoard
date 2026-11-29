import type { MediaHit } from "../../../shared/api/mediaTypes";
import type { WatchEntry } from "./model";
import { titleKey } from "../../../shared/domain/titleKey";
import { idsOf, type SourceIds } from "./sourceKey";

/** The id keys of a title; a TMDB id only counts within its media, as movie and tv ids overlap. */
function idKeys(ids: SourceIds, tmdbMedia: "movie" | "tv"): string[] {
    const keys: string[] = [];
    if (ids.imdbId) keys.push(`imdb:${ids.imdbId}`);
    if (ids.tmdbId) keys.push(`tmdb:${tmdbMedia}:${ids.tmdbId}`);
    if (ids.malId) keys.push(`mal:${ids.malId}`);
    return keys;
}

/** The id keys of an entry; an anime note also holds the MAL ids of its seasons (the parts of its series). */
function entryKeys(e: WatchEntry): string[] {
    const own = idKeys(idsOf(e), e.type === "Movie" ? "movie" : "tv");
    if (e.type !== "Anime") return own;
    return [...own, ...e.seasons.flatMap((s) => (s.malId > 0 ? [`mal:${s.malId}`] : []))];
}

/**
 * Whether the watchlist already holds the hit: by source id first, then by exact normalised title (for entries added
 * by hand). Never fuzzy, so a sequel is not taken for its predecessor.
 */
export function isInLibrary(entries: readonly WatchEntry[], hit: MediaHit): boolean {
    const hitKeys = new Set(idKeys(hit, hit.kind === "movie" ? "movie" : "tv"));
    const hitTitle = titleKey(hit.title);
    return entries.some(
        (e) =>
            entryKeys(e).some((k) => hitKeys.has(k)) ||
            (hitTitle !== "" && titleKey(e.name) === hitTitle),
    );
}
