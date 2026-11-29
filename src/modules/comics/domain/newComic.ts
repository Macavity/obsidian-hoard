import { toIsoDate } from "../../../shared/domain/date";
import { safeName } from "../../../shared/domain/safeName";
import { COMIC_FOLDER, type ComicEntry } from "./model";
import { boundedRead, toVolumeMode, type TrackingMode } from "./progress";
import { withReleaseDate } from "./release";

/** What the comic form edits: everything an entry made by hand starts with, and what an edit changes. */
export interface ComicDraft {
    name: string;
    author: string[];
    category: string[];
    platform: string[];
    /** A known status, or the one an entry already has (an unknown one is kept as written). */
    status: string;
    rating: number;
    mode: TrackingMode;
    chaptersRead: number;
    totalChapters: number;
    /** How many volumes a switch to volume mode creates. */
    volumeCount: number;
    cover: string;
    url: string;
    dateStarted: string;
    releaseDate: string;
    malId: number;
    comicVineId: number;
    wikidataId: string;
    /** The user keeps volumes and chapter total as they are. */
    totalsLocked: boolean;
}

/** A blank draft: Plan to read, chapter mode, nothing else. */
export function blankDraft(name: string): ComicDraft {
    return {
        name,
        author: [],
        category: [],
        platform: [],
        status: "Plan to read",
        rating: 0,
        mode: "chapters",
        chaptersRead: 0,
        totalChapters: 0,
        volumeCount: 0,
        cover: "",
        url: "",
        dateStarted: "",
        releaseDate: "",
        malId: 0,
        comicVineId: 0,
        wikidataId: "",
        totalsLocked: false,
    };
}

/**
 * A new entry from a draft, with the id `Comics/<safe name>`; added and modified are `now`. Volume mode creates
 * "Volume 1…N" and keeps the chapter counter. A future release date makes it To be released, whatever status was chosen.
 */
export function newComic(draft: ComicDraft, now: Date): ComicEntry {
    const stamp = now.toISOString();
    const base: ComicEntry = {
        id: `${COMIC_FOLDER}/${safeName(draft.name)}`,
        name: draft.name,
        status: draft.status,
        rating: draft.rating,
        dateStarted: draft.dateStarted,
        dateFinished: "",
        dateAdded: stamp,
        dateModified: stamp,
        releaseDate: "",
        url: draft.url,
        cover: draft.cover,
        category: draft.category,
        platform: draft.platform,
        favorite: false,
        dateFavorited: "",
        history: [],
        author: draft.author,
        malId: draft.malId,
        comicVineId: draft.comicVineId,
        wikidataId: draft.wikidataId,
        chaptersRead: boundedRead(draft.chaptersRead, draft.totalChapters),
        totalChapters: draft.totalChapters,
        volumes: [],
        totalsLocked: draft.totalsLocked,
        lastRead: "",
    };
    const shaped = draft.mode === "volumes" ? toVolumeMode(base, draft.volumeCount) : base;
    return withReleaseDate(shaped, draft.releaseDate, toIsoDate(now));
}
