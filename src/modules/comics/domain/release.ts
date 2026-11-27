import { isFuture } from "../../../shared/domain/date";
import type { ComicEntry } from "./model";

/**
 * Sets the entry's release date. A future full date makes the status To be released; that is the only
 * automation: clearing the date, a past date or the date passing never change the status.
 */
export function withReleaseDate(e: ComicEntry, date: string, today: string): ComicEntry {
    return { ...e, releaseDate: date, status: isFuture(date, today) ? "To be released" : e.status };
}
