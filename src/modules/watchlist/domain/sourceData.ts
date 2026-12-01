import type { SourceRating } from "../../../shared/api/mediaTypes";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";

/** What the sources said about one title, kept in the device cache under its source key, never in the note. */
export interface SourceData {
    director: string[];
    cast: string[];
    studio: string[];
    trailer: string;
    ratings: SourceRating[];
    /** Epoch ms of the last rating fetch; 0 = never. */
    ratingsAt: number;
    /** The film's TMDB collection with at least two parts; null = none known. */
    collection: TmdbCollection | null;
}

/** A field fetched on its own, with its own retry state; `seasonDates` is the check of the seasons' release dates. */
export type SourceField = "poster" | "seasons" | "seasonDates" | "credits" | "studio" | "trailer" | "rating" | "collection";

export function emptySourceData(): SourceData {
    return { director: [], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collection: null };
}
