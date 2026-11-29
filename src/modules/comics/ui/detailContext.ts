// The settings the comics' detail view reads.

import type { ReadonlySettings } from "../../settings/exports";

/** The settings the detail view reads; they include the rules of `domain/progress`. */
export type ComicDetailSettings = Pick<
    ReadonlySettings,
    "comicStatusColors" | "readPlatforms" | "typeColors" | "ratingTiers" | "halfStarRatings" | "dateFormat" | "autoCompleteOnLastEpisode" | "setFinishDateAutomatically"
>;
