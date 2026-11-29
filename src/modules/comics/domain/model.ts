/** The entry model of the comics: manga and comics of any origin, one note each in one folder. */

import type { EntryBase } from "../../../shared/domain/entry";
import type { TypeFolder } from "../../../shared/storage/VaultLayout";

/** The one folder of the comics; the type of an entry follows from its source ids, not from the folder. */
export const COMIC_FOLDER = "Comics" satisfies TypeFolder;

/** Also the fixed order of status sorting and the By status shelf. */
export const COMIC_STATUSES = ["Reading", "Plan to read", "Completed", "To be released", "Dropped"] as const;
export type ComicStatus = (typeof COMIC_STATUSES)[number];

/** To be released is set once by a future release date, never picked by hand. */
export const PICKABLE_COMIC_STATUSES: readonly ComicStatus[] = COMIC_STATUSES.filter((s) => s !== "To be released");

export const isComicStatus = (s: string): s is ComicStatus => COMIC_STATUSES.some((known) => known === s);

/** One volume of a comic tracked by volumes. */
export interface Volume {
    name: string;
    read: boolean;
    /** `YYYY-MM-DD`, or '' for none; a future date keeps the volume out of every count. */
    releaseDate: string;
}

export interface ComicEntry extends EntryBase {
    /** Only what the user wrote; the source's author lives in the cache. */
    author: string[];
    /** Source ids, '' / 0 = none. */
    malId: number;
    comicVineId: number;
    wikidataId: string;
    /** Chapter mode; also kept, untouched, next to volumes. */
    chaptersRead: number;
    /** 0 = unknown. */
    totalChapters: number;
    /** Non-empty = volume mode. */
    volumes: Volume[];
    /** The user keeps volumes and chapter total as they are: no source changes them. */
    totalsLocked: boolean;
    /** ISO timestamp of the last chapter read, volume ticked or switch to Completed; '' = never. */
    lastRead: string;
}
