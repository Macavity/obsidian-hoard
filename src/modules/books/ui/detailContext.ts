// The settings the books' detail view reads.

import type { ReadonlySettings } from "../../settings/exports";

/** The settings the detail view reads; they include the rules of `domain/progress`. Books reuse the comic status colours. */
export type BookDetailSettings = Pick<
    ReadonlySettings,
    "comicStatusColors" | "readPlatforms" | "typeColors" | "ratingTiers" | "halfStarRatings" | "dateFormat" | "autoCompleteOnLastEpisode" | "setFinishDateAutomatically"
>;
