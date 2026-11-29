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
}

/** A field fetched on its own, with its own retry state; `seasonDates` is the check of the seasons' release dates. */
export type SourceField = "poster" | "seasons" | "seasonDates" | "credits" | "studio" | "trailer" | "rating";

export function emptySourceData(): SourceData {
    return { director: [], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0 };
}
