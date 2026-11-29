import type { Season, WatchEntry } from "./model";

/** Test builders for watch entries; every field has a plain default. */

export function season(fields: Partial<Season> = {}): Season {
    return { name: "Season 1", episodes: 0, watched: [], skipped: [], releaseDate: "", ...fields };
}

export function movie(fields: Partial<WatchEntry> = {}): WatchEntry {
    return {
        id: "Movie/Heat",
        name: "Heat",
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

/** A series whose seasons are numbered "Season 1", "Season 2", … unless a name is given. */
export function series(seasons: Partial<Season>[] = [], fields: Partial<WatchEntry> = {}): WatchEntry {
    return movie({
        id: "Series/Dark",
        name: "Dark",
        type: "Series",
        status: "Watching",
        seasons: seasons.map((s, i) => season({ name: `Season ${i + 1}`, ...s })),
        ...fields,
    });
}
