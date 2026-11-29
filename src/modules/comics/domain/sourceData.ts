import type { SourceKind } from "../../../shared/api/comicTypes";

/** What the sources said about one comic, kept in the device cache under its source keys, never in the note. */
export interface ComicSourceData {
    author: string[];
    publisher: string;
    kind: SourceKind | "";
    /** 0 = unknown. */
    totalChapters: number;
    totalVolumes: number;
    coverUrl: string;
    releaseDate: string;
    url: string;
}

export function emptyComicSourceData(): ComicSourceData {
    return { author: [], publisher: "", kind: "", totalChapters: 0, totalVolumes: 0, coverUrl: "", releaseDate: "", url: "" };
}

/** What has a retry state of its own: the cached details, and the cover and totals, which live in the note. */
export type ComicSourceField = "details" | "cover" | "totals";
