import type { BookEntry } from "./model";
import type { BookSourceData } from "./sourceData";

/** The authors shown: the note's when it names one, else the source's from the cache. */
export function shownAuthor(e: Pick<BookEntry, "author">, data?: BookSourceData): string[] {
    return [...(e.author.length > 0 ? e.author : (data?.authors ?? []))];
}
