/** What the comic sources say about a title. Empty means `''`, `0` or `[]`. */

/** A source that delivers comic data, in ranking order: Tenrai (MyAnimeList manga), Comic Vine, Wikidata. */
export type ComicSource = "tenrai" | "comicvine" | "wikidata";

/** The kinds a source names for a comic; each maps to a category of the user's choice. */
export const SOURCE_KINDS = ["Manga", "Manhwa", "Manhua", "One-shot", "Doujinshi", "Comic", "Graphic novel", "Webcomic", "Comic strip"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** A search hit; ids are 0 / '' where the source does not know them. */
export interface ComicHit {
    source: ComicSource;
    malId: number;
    comicVineId: number;
    wikidataId: string;
    title: string;
    authors: string[];
    year: string;
    coverUrl: string;
    kind: SourceKind | "";
}

export interface ComicDetails extends ComicHit {
    url: string;
    releaseDate: string;
    totalChapters: number;
    totalVolumes: number;
    publisher: string;
}
