import type { ApiSource } from "../../../shared/api/apiError";
import type { MediaDetails, RatingKind, SourceRating } from "../../../shared/api/mediaTypes";

/** A source that delivers title data. */
export type SourceName = "tmdb" | "cinemeta" | "omdb" | "tenrai";

/**
 * The fixed ranking (docs/data-sources.md): TMDB, Cinemeta, OMDb for films and series, Tenrai for anime. Each
 * source answers only its own kinds, so one order serves search and details alike.
 */
export const SEARCH_ORDER: readonly SourceName[] = ["tmdb", "cinemeta", "omdb", "tenrai"];

const RATING_KINDS: readonly RatingKind[] = ["imdb", "rt", "mal"];
const STUDIO_SOURCES: readonly ApiSource[] = ["tmdb", "tenrai"];

/** Which sources a rating kind is taken from, best first. */
const RATING_SOURCES: Record<RatingKind, readonly ApiSource[]> = {
    imdb: ["omdb", "cinemeta"],
    rt: ["omdb"],
    mal: ["tenrai"],
};

/**
 * Whether one of the `failed` sources delivers `field`: its empty value then says nothing about the title. Studios
 * and ratings have fixed sources; every other field can come from any source.
 */
export function couldDeliver(field: "poster" | "seasons" | "credits" | "studio" | "trailer" | "rating", failed: readonly ApiSource[]): boolean {
    if (field === "studio") return failed.some((s) => STUDIO_SOURCES.includes(s));
    if (field === "rating") return failed.some((s) => Object.values(RATING_SOURCES).some((sources) => sources.includes(s)));
    return failed.length > 0;
}

const rankOf = (source: ApiSource): number => SEARCH_ORDER.findIndex((name) => name === source);

/**
 * Whether a failed source ranks at or above the one the seasons came from: it might have named them differently, so
 * they must not be merged into seasons the note already has. A failure ranked below changes nothing; an unranked one
 * counts as above. Without `seasonsSource` the lead `source` stands in.
 */
export function seasonsInDoubt(d: MediaDetails): boolean {
    const from = rankOf(d.seasonsSource ?? d.source);
    return (d.failed ?? []).some((source) => rankOf(source) <= from);
}

/** The ratings after an answer: per kind the new one, else the held one, in the fixed order of the kinds. */
export function mergeRatings(held: readonly SourceRating[], fresh: readonly SourceRating[]): SourceRating[] {
    return RATING_KINDS.flatMap((kind) => fresh.find((r) => r.kind === kind) ?? held.find((r) => r.kind === kind) ?? []);
}

type ComposedField = Exclude<keyof MediaDetails, "failed" | "anime" | "partialSeasons" | "seasonsSource">;
type Empty = string | number | readonly unknown[];
const filled = (value: Empty): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

/** The first non-empty value of the field in ranking order; the first source's empty value otherwise. */
function first<K extends ComposedField>(inOrder: readonly MediaDetails[], fallback: MediaDetails, field: K): MediaDetails[K] {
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
 * wins (`seasonsSource` names the one the seasons came from). Studios come from TMDB or Tenrai only; the IMDb rating from OMDb before Cinemeta, Rotten Tomatoes from OMDb
 * only, the MAL score from Tenrai.
 */
export function compose(inOrder: readonly [MediaDetails, ...MediaDetails[]]): MediaDetails {
    const [lead] = inOrder;
    const get = <K extends ComposedField>(field: K): MediaDetails[K] => first(inOrder, lead, field);
    const seasonsSource = inOrder.find((d) => d.seasons.length > 0)?.source;
    return {
        ...(seasonsSource ? { seasonsSource } : {}),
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
        ratings: RATING_KINDS.flatMap((kind) => ratingOf(inOrder, kind)),
    };
}
