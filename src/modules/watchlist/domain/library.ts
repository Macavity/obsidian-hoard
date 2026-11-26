import type { MediaHit } from "../../../shared/api/mediaTypes";
import type { WatchEntry } from "./model";
import { idsOf, type SourceIds } from "./sourceKey";

/** Punctuation of the common scripts; letters and digits of any script stay, so CJK titles still compare. */
const PUNCTUATION =
    /[!-/:-@[-`{-~\u00a1-\u00bf\u00d7\u00f7\u2010-\u205e\u2212\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]+/g;

/** Comparable title: accents and punctuation gone, spaces collapsed, lower case; articles stay. '' when nothing is left. */
export function titleKey(title: string): string {
    return title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(PUNCTUATION, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

/** The id keys of a title; a TMDB id only counts within its media, as movie and tv ids overlap. */
function idKeys(ids: SourceIds, tmdbMedia: "movie" | "tv"): string[] {
    const keys: string[] = [];
    if (ids.imdbId) keys.push(`imdb:${ids.imdbId}`);
    if (ids.tmdbId) keys.push(`tmdb:${tmdbMedia}:${ids.tmdbId}`);
    if (ids.malId) keys.push(`mal:${ids.malId}`);
    return keys;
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
            idKeys(idsOf(e), e.type === "Movie" ? "movie" : "tv").some((k) => hitKeys.has(k)) ||
            (hitTitle !== "" && titleKey(e.name) === hitTitle),
    );
}
