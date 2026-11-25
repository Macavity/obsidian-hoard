import type { ApiSource } from "../../../shared/api/apiError";
import type { MediaDetails, RatingKind, SourceRating } from "../../../shared/api/mediaTypes";

/** A source that delivers title data. */
export type SourceName = "tmdb" | "cinemeta" | "omdb" | "tenrai";

/**
 * The fixed ranking (docs/data-sources.md): TMDB, Cinemeta, OMDb for films and series, Tenrai for anime. Each
 * source answers only its own kinds, so one order serves search and details alike.
 */
export const SEARCH_ORDER: readonly SourceName[] = ["tmdb", "cinemeta", "omdb", "tenrai"];

const STUDIO_SOURCES: readonly ApiSource[] = ["tmdb", "tenrai"];

/** Which sources a rating kind is taken from, best first. */
const RATING_SOURCES: Record<RatingKind, readonly ApiSource[]> = {
    imdb: ["omdb", "cinemeta"],
    rt: ["omdb"],
    mal: ["tenrai"],
};

type Empty = string | number | readonly unknown[];
const filled = (value: Empty): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

/** The first non-empty value of the field in ranking order; the first source's empty value otherwise. */
function first<K extends keyof MediaDetails>(inOrder: readonly MediaDetails[], fallback: MediaDetails, field: K): MediaDetails[K] {
    for (const d of inOrder) {
        const value = d[field];
        if (filled(value)) return value;
    }
    return fallback[field];
}

function ratingOf(inOrder: readonly MediaDetails[], kind: RatingKind): SourceRating[] {
    for (const source of RATING_SOURCES[kind]) {
        const rating = inOrder.find((d) => d.source === source)?.ratings.find((r) => r.kind === kind && r.value > 0);
        if (rating) return [rating];
    }
    return [];
}

/**
 * One record out of the answers of several sources, given in ranking order: per field the first source with a value
 * wins. Studios come from TMDB or Tenrai only; the IMDb rating from OMDb before Cinemeta, Rotten Tomatoes from OMDb
 * only, the MAL score from Tenrai.
 */
export function compose(inOrder: readonly [MediaDetails, ...MediaDetails[]]): MediaDetails {
    const [lead] = inOrder;
    const get = <K extends keyof MediaDetails>(field: K): MediaDetails[K] => first(inOrder, lead, field);
    return {
        source: lead.source,
        kind: lead.kind,
        imdbId: get("imdbId"),
        tmdbId: get("tmdbId"),
        malId: get("malId"),
        title: get("title"),
        releaseDate: get("releaseDate"),
        posterUrl: get("posterUrl"),
        url: get("url"),
        runtime: get("runtime"),
        seasons: get("seasons"),
        director: get("director"),
        cast: get("cast"),
        studio: inOrder.find((d) => STUDIO_SOURCES.includes(d.source) && d.studio.length > 0)?.studio ?? [],
        trailerUrl: get("trailerUrl"),
        ratings: (["imdb", "rt", "mal"] as const).flatMap((kind) => ratingOf(inOrder, kind)),
    };
}
