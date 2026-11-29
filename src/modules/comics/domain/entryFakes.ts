import type { ComicEntry } from "./model";

/** Test builder for comic entries; every field has a plain default. */
export function fakeComic(part: Partial<ComicEntry> = {}): ComicEntry {
    return {
        id: "Comics/Solo Leveling",
        name: "Solo Leveling",
        status: "Plan to read",
        rating: 0,
        dateStarted: "",
        dateFinished: "",
        dateAdded: "",
        dateModified: "",
        releaseDate: "",
        url: "",
        cover: "",
        category: [],
        platform: [],
        favorite: false,
        dateFavorited: "",
        history: [],
        author: [],
        malId: 0,
        comicVineId: 0,
        wikidataId: "",
        chaptersRead: 0,
        totalChapters: 0,
        volumes: [],
        totalsLocked: false,
        lastRead: "",
        ...part,
    };
}
