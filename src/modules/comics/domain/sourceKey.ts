import { parseComicLink } from "./comicLink";
import type { ComicEntry } from "./model";

/** The source ids of a comic; 0 / '' = none. */
export interface ComicIds {
    malId: number;
    comicVineId: number;
    wikidataId: string;
}

/** The ids the entry's `url` points at; an AniList link carries no MAL id without a request. */
function idsOfUrl(url: string): ComicIds {
    const ids: ComicIds = { malId: 0, comicVineId: 0, wikidataId: "" };
    const link = parseComicLink(url);
    if (link?.source === "mal") ids.malId = link.id;
    if (link?.source === "comicvine") ids.comicVineId = link.id;
    if (link?.source === "wikidata") ids.wikidataId = link.id;
    return ids;
}

/** The source ids of a comic: each id property, else what its `url` points at. */
export function comicIdsOf(e: Pick<ComicEntry, "url" | "malId" | "comicVineId" | "wikidataId">): ComicIds {
    const fromUrl = idsOfUrl(e.url);
    return {
        malId: e.malId || fromUrl.malId,
        comicVineId: e.comicVineId || fromUrl.comicVineId,
        wikidataId: e.wikidataId || fromUrl.wikidataId,
    };
}

/**
 * The cache keys of a comic, one per id, in ranking order. MyAnimeList numbers manga apart from anime, so a manga
 * key is `mal-manga:<id>`, never the watchlist's `mal:<id>`.
 */
export function comicSourceKeys(ids: ComicIds): string[] {
    return [
        ...(ids.malId ? [`mal-manga:${ids.malId}`] : []),
        ...(ids.comicVineId ? [`comicvine:${ids.comicVineId}`] : []),
        ...(ids.wikidataId ? [`wikidata:${ids.wikidataId}`] : []),
    ];
}

/** The key a comic's source data is cached under: the first of its keys in ranking order; null without a source id. */
export function leadSourceKey(e: Pick<ComicEntry, "url" | "malId" | "comicVineId" | "wikidataId">): string | null {
    return comicSourceKeys(comicIdsOf(e))[0] ?? null;
}
