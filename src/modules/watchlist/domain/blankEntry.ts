import type { WatchEntry } from "./model";

/** A watch entry with every field at its blank default (a Movie to watch, unrated, no dates); `fields` override. */
export function blankEntry(fields: Partial<WatchEntry> = {}): WatchEntry {
    return {
        id: "",
        name: "",
        type: "Movie",
        status: "Plan to watch",
        priority: "",
        rating: 0,
        runtime: 0,
        dateStarted: "",
        dateFinished: "",
        dateAdded: "",
        dateModified: "",
        lastWatched: "",
        favorite: false,
        dateFavorited: "",
        history: [],
        releaseDate: "",
        url: "",
        cover: "",
        category: [],
        platform: [],
        imdbId: "",
        tmdbId: 0,
        malId: 0,
        director: [],
        cast: [],
        studio: [],
        trailer: "",
        communityRating: 0,
        addedDirector: [],
        addedCast: [],
        seasons: [],
        ...fields,
    };
}
