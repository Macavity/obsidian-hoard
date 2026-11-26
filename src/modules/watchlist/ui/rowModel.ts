// Turns a watch entry into the row of the list view; the table only draws it.

import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { formatDate } from "../../../shared/domain/date";
import { labelFor } from "../../../shared/i18n/labels";
import { isRecentlyReleased } from "../../../shared/listing/listOrder";
import type { ReadonlySettings } from "../../settings/exports";
import type { WatchEntry } from "../domain/model";
import { type CardSettings, toCardModel } from "./cardModel";

/** The settings a row reads. */
export type RowSettings = CardSettings & Pick<ReadonlySettings, "priorities" | "ratingTiers" | "dateFormat">;

export interface RowModel {
    id: string;
    title: string;
    badge: { text: string; color: string; colored: boolean };
    /** Empty for none. */
    year: string;
    /** Released in the last seven days. */
    recentlyArrived: boolean;
    /** 0..100; undefined = no bar. */
    progress?: number;
    priority?: { text: string; color: string };
    /** `Date Started` in the date format; empty for none. */
    started: string;
    rating?: { value: number; color: string };
    /** Coloured only with coloured badges. */
    status?: { text: string; color: string; colored: boolean };
}

const priorityOf = (e: WatchEntry, settings: RowSettings): RowModel["priority"] => {
    if (!e.priority) return undefined;
    const color = settings.priorities.find((p) => p.name === e.priority)?.color ?? NEUTRAL_COLOR;
    return { text: labelFor("priority", e.priority), color };
};

/** The rating in the colour of its tier (a half star takes the tier above). */
const ratingOf = (e: WatchEntry, settings: RowSettings): RowModel["rating"] => {
    if (e.rating <= 0) return undefined;
    const tier = settings.ratingTiers[Math.min(5, Math.ceil(e.rating)) - 1];
    return { value: e.rating, color: tier?.color ?? NEUTRAL_COLOR };
};

/** The row of one entry: badge, year, progress and status as on its card, plus priority, start date and rating. */
export function toRowModel(e: WatchEntry, settings: RowSettings, today: string): RowModel {
    const card = toCardModel(e, settings, today);
    return {
        id: e.id,
        title: e.name,
        badge: card.badge,
        year: card.year,
        recentlyArrived: isRecentlyReleased(e.releaseDate, today),
        progress: card.progress,
        priority: priorityOf(e, settings),
        started: e.dateStarted ? formatDate(e.dateStarted, settings.dateFormat) : "",
        rating: ratingOf(e, settings),
        status: card.status && { ...card.status, colored: settings.coloredTypeBadges },
    };
}
