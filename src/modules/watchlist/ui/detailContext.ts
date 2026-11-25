// What the sections of the detail view share: the settings they read and the editor they change the entry through.

import type { DateFormat } from "../../../shared/domain/date";
import type { WatchEntry, WatchStatus, WatchType } from "../domain/model";

/** The settings the detail view reads; the settings service provides them. */
export interface DetailSettings {
    readonly typeColors: Readonly<Record<WatchType, string>>;
    readonly statusColors: Readonly<Record<WatchStatus, string>>;
    readonly coloredTypeBadges: boolean;
    readonly priorities: readonly { readonly name: string; readonly color: string }[];
    readonly ratingTiers: readonly { readonly label: string; readonly color: string }[];
    readonly halfStarRatings: boolean;
    readonly dateFormat: DateFormat;
}

export interface DetailSettingsRead {
    get(): DetailSettings;
}

/** The entry a detail view shows and the one way to change it. */
export interface DetailEditor {
    /** The entry as the reader holds it now. */
    current(): WatchEntry;
    settings(): DetailSettings;
    /**
     * Saves `change` applied to the entry as it is when the save runs; saves run one after another, and the
     * view is redrawn after each.
     */
    edit(change: (e: WatchEntry) => WatchEntry): Promise<void>;
}

/** Colour of a value without a colour of its own. */
export const NEUTRAL_COLOR = "#888780";
