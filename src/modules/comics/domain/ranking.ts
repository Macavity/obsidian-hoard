import type { ComicDetails, ComicSource } from "../../../shared/api/comicTypes";
import type { ComicSourceData } from "./sourceData";

/** The fixed ranking of the comic sources (docs/data-sources.md). */
const RANK: readonly ComicSource[] = ["tenrai", "comicvine", "wikidata"];

type Empty = string | number | readonly unknown[];
const filled = (value: Empty): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

/**
 * One record out of the answers of the sources: per field the first source in the ranking (Tenrai, Comic Vine,
 * Wikidata) that delivers a value wins; a field no source fills stays empty.
 */
export function composeComic(bySource: Partial<Record<ComicSource, ComicDetails>>): ComicSourceData {
    const inOrder = RANK.flatMap((source) => bySource[source] ?? []);
    const first = <T extends Empty>(get: (d: ComicDetails) => T, empty: T): T => inOrder.map(get).find(filled) ?? empty;
    return {
        author: first((d) => d.authors, []),
        publisher: first((d) => d.publisher, ""),
        kind: first((d) => d.kind, ""),
        totalChapters: first((d) => d.totalChapters, 0),
        totalVolumes: first((d) => d.totalVolumes, 0),
        coverUrl: first((d) => d.coverUrl, ""),
        releaseDate: first((d) => d.releaseDate, ""),
        url: first((d) => d.url, ""),
    };
}
