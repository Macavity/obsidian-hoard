import type { ComicSource } from "../../../shared/api/comicTypes";
import type { ComicIds } from "./sourceKey";

/** The name a source goes by: Tenrai serves MyAnimeList's data, so its entries are named and linked as MyAnimeList. */
export const SOURCE_NAMES: Readonly<Record<ComicSource, string>> = { tenrai: "MyAnimeList", comicvine: "Comic Vine", wikidata: "Wikidata" };

export interface SourceLink {
    source: ComicSource;
    name: string;
    /** Built here from the id, so always https. */
    url: string;
}

const QID = /^Q\d+$/;

/** One link per source id of a comic, in ranking order; an id that is none (a Wikidata id not of the form Q…) has none. */
export function sourceLinks(ids: ComicIds): SourceLink[] {
    const links: SourceLink[] = [];
    if (ids.malId > 0) links.push({ source: "tenrai", name: SOURCE_NAMES.tenrai, url: `https://myanimelist.net/manga/${ids.malId}` });
    if (ids.comicVineId > 0) links.push({ source: "comicvine", name: SOURCE_NAMES.comicvine, url: `https://comicvine.gamespot.com/volume/4050-${ids.comicVineId}/` });
    if (QID.test(ids.wikidataId)) links.push({ source: "wikidata", name: SOURCE_NAMES.wikidata, url: `https://www.wikidata.org/wiki/${ids.wikidataId}` });
    return links;
}
