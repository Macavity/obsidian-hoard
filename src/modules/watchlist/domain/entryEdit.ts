import type { WatchEntry, WatchType } from "./model";
import { type SeasonLine, applySeasonEdit } from "./seasonText";

/** What the edit form changed: only fields whose value differs from the entry the form opened with. */
export interface EntryEdit {
    name?: string;
    type?: WatchType;
    runtime?: number;
    url?: string;
    cover?: string;
    category?: string[];
    trailer?: string;
    /** The seasons text as read; present only when the text changed. */
    seasons?: SeasonLine[];
}

/** The entry as a favourite or not; a new favourite takes `now` as its date, an existing one keeps its date. */
export function withFavorite(e: WatchEntry, on: boolean, now: Date): WatchEntry {
    if (!on) return { ...e, favorite: false, dateFavorited: "" };
    return { ...e, favorite: true, dateFavorited: (e.favorite && e.dateFavorited) || now.toISOString() };
}

/**
 * The entry after an edit from the edit form, applied to `current` (the entry as it is when the save runs), so a
 * change made elsewhere meanwhile stays. A film has no seasons: one that becomes a film drops them (the note keeps its
 * `Seasons`), one that becomes a series or anime starts with what the seasons text says. Series and anime trade
 * places with everything kept. Seasons keep the progress at their position; a completed entry stays fully ticked.
 */
export function applyEdit(current: WatchEntry, edit: EntryEdit, today: string): WatchEntry {
    const { seasons, ...fields } = edit;
    const next: WatchEntry = { ...current, ...fields };
    if (next.type === "Movie") return { ...next, seasons: [] };
    if (!seasons) return next;
    return { ...next, seasons: applySeasonEdit(current.seasons, seasons, current.status === "Completed", today) };
}
