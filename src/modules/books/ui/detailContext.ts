// What the sections of the books' detail view share: the settings they read and the editor they change the entry through.

import type { ReadonlySettings } from "../../settings/exports";
import type { BookEntry } from "../domain/model";

/** The settings the detail view reads; they include the rules of `domain/progress`. Books reuse the comic status colours. */
export type BookDetailSettings = Pick<
    ReadonlySettings,
    "comicStatusColors" | "readPlatforms" | "typeColors" | "ratingTiers" | "halfStarRatings" | "dateFormat" | "autoCompleteOnLastEpisode" | "setFinishDateAutomatically"
>;

/** The entry a detail view shows and the one way to change it. */
export interface BookEditor {
    /** The entry as the view shows it now. */
    current(): BookEntry;
    settings(): BookDetailSettings;
    /**
     * Saves `change` applied to the entry as it is when the save runs; saves run one after another, and the view is
     * redrawn after each.
     */
    edit(change: (e: BookEntry) => BookEntry): Promise<void>;
}
