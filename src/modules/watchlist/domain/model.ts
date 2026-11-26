/** The entry model of the watchlist: films, series and anime, one note each. */

export const WATCH_TYPES = ["Movie", "Series", "Anime"] as const;
export type WatchType = (typeof WATCH_TYPES)[number];

/** Also the fixed order of status sorting and the By status shelf. */
export const WATCH_STATUSES = ["Watching", "Plan to watch", "Completed", "To be released", "Dropped"] as const;
export type WatchStatus = (typeof WATCH_STATUSES)[number];

/** To be released is set once by a future release date, never picked by hand. */
export const PICKABLE_STATUSES: readonly WatchStatus[] = WATCH_STATUSES.filter((s) => s !== "To be released");

export const isWatchStatus = (s: string): s is WatchStatus => WATCH_STATUSES.some((known) => known === s);

/** A section of a series or anime. Episode numbers are 1-based and season-internal. */
export interface Season {
    name: string;
    episodes: number;
    /** Sorted, unique; may hold numbers beyond `episodes`, which do not count but are kept in the note. */
    watched: number[];
    /** Sorted, unique. */
    skipped: number[];
    /** `YYYY-MM-DD`, or '' for none; a future date keeps the season out of every count. */
    releaseDate: string;
}

export interface WatchEntry {
    /** Note path below the root folder without extension, e.g. `Series/Dark`. */
    id: string;
    name: string;
    /** Decided by the folder, never by the `Type` property. */
    type: WatchType;
    /** One of WATCH_STATUSES as a rule; a value outside it is read and kept as written. */
    status: string;
    /** '' = none; a missing property reads as ''. */
    priority: string;
    /** 0 = unrated. */
    rating: number;
    /** Minutes per episode, or of the film. */
    runtime: number;
    /** Date-only fields: `YYYY-MM-DD` or ''. */
    dateStarted: string;
    dateFinished: string;
    /** ISO timestamps. */
    dateAdded: string;
    dateModified: string;
    /** ISO timestamp of the last episode ticked, film marked watched or switch to Completed; '' = never. */
    lastWatched: string;
    /** Only boolean `true` in the note is a favourite. */
    favorite: boolean;
    /** ISO timestamp the favourite was set; '' without one. */
    dateFavorited: string;
    releaseDate: string;
    url: string;
    cover: string;
    /** Tags of the user; no effect on the path. */
    category: string[];
    /** Source ids, '' / 0 = none. */
    imdbId: string;
    tmdbId: number;
    malId: number;
    /**
     * The user's overrides read from the note, never API data: names, trailer link, rating (0 = none). The value
     * shown is the source's unless one is set here.
     */
    director: string[];
    cast: string[];
    studio: string[];
    trailer: string;
    communityRating: number;
    /** Names the user added by hand, shown after the source's. */
    addedDirector: string[];
    addedCast: string[];
    /** Always [] for a film. */
    seasons: Season[];
}
