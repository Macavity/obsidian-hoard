import { ratingField, searchItems, yearField, type SearchFieldSpec } from "../../../shared/listing/search";
import type { ComicEntry } from "./model";

/** The fields the comics search covers; also the field list of the help dialog. `authorOf` gives the authors shown. */
export function comicSearchFields(authorOf: (e: ComicEntry) => readonly string[]): SearchFieldSpec<ComicEntry>[] {
    return [
        { name: "title", weight: 0.6, text: (e) => [e.name] },
        { name: "author", weight: 0.2, text: (e) => [...authorOf(e)] },
        { name: "category", weight: 0.1, text: (e) => e.category },
        { name: "platform", weight: 0.1, text: (e) => e.platform },
        yearField((e) => e.releaseDate),
        ratingField(),
        // the chapters a comic has; unknown matches no range
        { name: "chapters", number: (e) => (e.totalChapters > 0 ? e.totalChapters : null) },
    ];
}

/** The ids of the comics matching `query`, or null when no search is active. */
export function matchedComics(entries: readonly ComicEntry[], query: string, authorOf: (e: ComicEntry) => readonly string[]): ReadonlySet<string> | null {
    return searchItems(entries, { id: (e) => e.id, fields: comicSearchFields(authorOf) }, query);
}
