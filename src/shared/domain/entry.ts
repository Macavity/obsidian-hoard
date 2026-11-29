import type { HistoryEvent } from "./history";

/** The base contract of an entry: the fields every owner's entry has, one note each. */
export interface EntryBase {
    /** Note path below the root folder without extension, e.g. `Series/Dark`. */
    id: string;
    name: string;
    /** One of the owner's statuses as a rule; a value outside them is read and kept as written. */
    status: string;
    /** 0 = unrated. */
    rating: number;
    /** Date-only fields: `YYYY-MM-DD` or ''. */
    dateStarted: string;
    dateFinished: string;
    /** ISO timestamps. */
    dateAdded: string;
    dateModified: string;
    releaseDate: string;
    url: string;
    cover: string;
    /** Tags of the user; no effect on the path. */
    category: string[];
    /** Where the user watches or reads it; no effect on the path. */
    platform: string[];
    /** Only boolean `true` in the note is a favourite. */
    favorite: boolean;
    /** ISO timestamp the favourite was set; '' without one. */
    dateFavorited: string;
    /** The entry's history lines, parsed; foreign lines are not included. Written by stamped saves. */
    history: HistoryEvent[];
}

/** The entry as a favourite or not; a new favourite takes `now` as its date, an existing one keeps its date. */
export function withFavorite<E extends EntryBase>(e: E, on: boolean, now: Date): E {
    if (!on) return { ...e, favorite: false, dateFavorited: "" };
    return { ...e, favorite: true, dateFavorited: (e.favorite && e.dateFavorited) || now.toISOString() };
}
