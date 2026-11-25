// What the sections of the detail view share: the settings they read and the editor they change the entry through.

import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import type { HoardSettings } from "../../settings/exports";
import type { WatchEntry } from "../domain/model";

/** The settings the detail view reads. */
export type DetailSettings = DeepReadonly<
    Pick<HoardSettings, "typeColors" | "statusColors" | "coloredTypeBadges" | "priorities" | "ratingTiers" | "halfStarRatings" | "dateFormat">
>;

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
