import { isFuture } from "../../../shared/domain/date";
import type { WatchEntry } from "./model";

/**
 * Sets the entry's release date. A future full date makes the status To be released; that is the only
 * automation: clearing the date, a past date or the date passing never change the status.
 */
export function withReleaseDate(e: WatchEntry, date: string, today: string): WatchEntry {
    return { ...e, releaseDate: date, status: isFuture(date, today) ? "To be released" : e.status };
}
