import type { WatchEntry } from "./model";
import { parseTitleLink } from "./titleLink";

/** Key of an entry's source data in the device cache: `mal:<id>`, `imdb:<tt…>` or `tmdb:<movie|tv>:<id>`. */
export type SourceKey = string;

export interface SourceIds {
    imdbId: string;
    tmdbId: number;
    malId: number;
}

/** The ids found in the entry's `url`; a bare id is no link, an AniList link carries no MAL id. */
function idsOfUrl(url: string): SourceIds {
    const ids: SourceIds = { imdbId: "", tmdbId: 0, malId: 0 };
    if (/^tt\d+$/i.test(url.trim())) return ids;
    const link = parseTitleLink(url);
    if (link?.kind === "imdb") ids.imdbId = link.imdbId;
    if (link?.kind === "tmdb") ids.tmdbId = link.tmdbId;
    if (link?.kind === "mal") ids.malId = link.malId;
    return ids;
}

/** The source ids of an entry: each id property, else what its `url` points at. */
export function idsOf(e: Pick<WatchEntry, "url" | "imdbId" | "tmdbId" | "malId">): SourceIds {
    const fromUrl = idsOfUrl(e.url);
    return {
        imdbId: e.imdbId || fromUrl.imdbId,
        tmdbId: e.tmdbId || fromUrl.tmdbId,
        malId: e.malId || fromUrl.malId,
    };
}

/** The cache key of an entry; null without a source id, so nothing is ever guessed. */
export function sourceKeyOf(e: Pick<WatchEntry, "type" | "url" | "imdbId" | "tmdbId" | "malId">): SourceKey | null {
    const ids = idsOf(e);
    if (e.type === "Anime") return ids.malId ? `mal:${ids.malId}` : null;
    if (ids.imdbId) return `imdb:${ids.imdbId}`;
    if (ids.tmdbId) return `tmdb:${e.type === "Movie" ? "movie" : "tv"}:${ids.tmdbId}`;
    return null;
}
