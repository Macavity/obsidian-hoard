import type { ComicEntry } from "./model";
import type { ComicSourceData } from "./sourceData";

/** The authors shown: the note's when it names one, else the source's from the cache. */
export function shownAuthor(e: Pick<ComicEntry, "author">, data?: ComicSourceData): string[] {
    return [...(e.author.length > 0 ? e.author : (data?.author ?? []))];
}
