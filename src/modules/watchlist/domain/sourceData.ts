import type { SourceRating } from "../../../shared/api/mediaTypes";

/** What the sources said about one title, kept in the device cache under its source key, never in the note. */
export interface SourceData {
    director: string[];
    cast: string[];
    studio: string[];
    trailer: string;
    ratings: SourceRating[];
    /** Epoch ms of the last rating fetch; 0 = never. */
    ratingsAt: number;
    /** TMDB collection; null = never checked, 0 = the title is in none. */
    collectionId: number | null;
}

/** A field fetched on its own, with its own retry state. */
export type SourceField = "poster" | "seasons" | "credits" | "studio" | "trailer" | "rating" | "collection";

export function emptySourceData(): SourceData {
    return { director: [], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collectionId: null };
}
