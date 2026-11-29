import { blankEntry } from "./blankEntry";
import type { Season, WatchEntry } from "./model";

/** Test builders for watch entries; every field has a plain default. */

export function season(fields: Partial<Season> = {}): Season {
    return { name: "Season 1", episodes: 0, watched: [], skipped: [], releaseDate: "", malId: 0, ...fields };
}

export function movie(fields: Partial<WatchEntry> = {}): WatchEntry {
    return blankEntry({ id: "Movie/Heat", name: "Heat", ...fields });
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
