import { ApiError } from './apiError';
import type { Http } from './http';
import { getJson, missingAsNull } from './http';
import { httpsOrEmpty } from './httpsUrl';
import type { AnimeLink, AnimeRelations, MediaDetails, MediaHit, SourceRating } from './mediaTypes';
import { creditNames, datePart, detailsOf, hitOf, positiveId, SEARCH_LIMIT, startYear, youtubeUrl } from './fields';
import type { ComicDetails, ComicHit, SourceKind } from './comicTypes';
import { at, readList, readOptionalNumber, readRecord, readString } from '../domain/read';

/** Jikan-v4-compatible mirror of MyAnimeList data; the default since the public Jikan API shut down. */
export const TENRAI_BASE = 'https://api.tenrai.org/v1';

/** Minimum gap between two Tenrai requests (Jikan schema services allow about three per second). */
export const TENRAI_GAP_MS = 400;

/** Where anime requests go. `valid: false` = the typed address was unusable, so the default is used. */
export interface TenraiEndpoint { base: string; headers: Record<string, string>; custom: boolean; valid: boolean }

const PAGE_SIZE = 25;
/** Pages one search may read; two hold more than `SEARCH_LIMIT` hits. */
const MAX_PAGES = 2;
type Raw = Record<string, unknown>;

/** An https base without query, hash or login, trailing slashes cut; null when it is none. */
function customBase(raw: string): string | null {
    let u: URL;
    try { u = new URL(raw); } catch { return null; }
    if (u.protocol !== 'https:' || u.search || u.hash || u.username || u.password) return null;
    return u.toString().replace(/\/+$/, '');
}

/** The endpoint the user typed, or the default. The key only ever goes to a custom endpoint, never to Tenrai. */
export function resolveTenraiEndpoint(custom: string, key: string): TenraiEndpoint {
    const typed = custom.trim();
    const base = typed ? customBase(typed) : TENRAI_BASE;
    if (base === null) return { base: TENRAI_BASE, headers: {}, custom: false, valid: false };
    if (base === TENRAI_BASE) return { base, headers: {}, custom: false, valid: true };
    // a key never goes to Tenrai's host, whatever path the address names
    const token = new URL(base).host === new URL(TENRAI_BASE).host ? '' : key.trim();
    return { base, headers: token ? { Authorization: `Bearer ${token}` } : {}, custom: true, valid: true };
}

function fetchJson(http: Http, ep: TenraiEndpoint, path: string): Promise<unknown> {
    return getJson(http, 'tenrai', `${ep.base}${path}`, { headers: ep.headers, credentialSent: 'Authorization' in ep.headers });
}

function posterOf(raw: Raw): string {
    const jpg = readRecord(at(raw.images, 'jpg'));
    const url = readString(jpg.large_image_url) || readString(jpg.image_url) || readString(jpg.small_image_url);
    return httpsOrEmpty(url);
}

function hitOfRaw(raw: Raw): MediaHit | undefined {
    const malId = positiveId(raw.mal_id);
    if (!malId) return undefined;
    return hitOf('tenrai', 'anime', {
        malId,
        title: readString(raw.title_english) || readString(raw.title),
        releaseDate: datePart(at(raw.aired, 'from')),
        posterUrl: posterOf(raw),
    });
}

export async function searchTenrai(http: Http, ep: TenraiEndpoint, query: string): Promise<MediaHit[]> {
    const hits: MediaHit[] = [];
    // bounded: an endpoint that always names a next page must not hold the request queue forever
    for (let page = 1; page <= MAX_PAGES && hits.length < SEARCH_LIMIT; page++) {
        const q = encodeURIComponent(query);
        const json = await fetchJson(http, ep, `/anime?q=${q}&limit=${PAGE_SIZE}&sfw=false&page=${page}`);
        hits.push(...readList(at(json, 'data'), (row) => hitOfRaw(readRecord(row))));
        if (at(json, 'pagination', 'has_next_page') !== true) break;
    }
    return hits.slice(0, SEARCH_LIMIT);
}

/** "24 min per ep" -> 24, "1 hr 55 min" -> 115, anything else -> 0. */
function parseDuration(v: unknown): number {
    const text = readString(v);
    const hours = Number(/(\d+)\s*hr/.exec(text)?.[1] ?? 0);
    const minutes = Number(/(\d+)\s*min/.exec(text)?.[1] ?? 0);
    return hours * 60 + minutes;
}

function trailerOf(raw: Raw): string {
    const t = readRecord(raw.trailer);
    return [t.youtube_id, t.url, t.embed_url].map((v) => youtubeUrl(readString(v))).find((url) => url !== '') ?? '';
}

function ratingsOf(raw: Raw): SourceRating[] {
    const value = readOptionalNumber(raw.score) ?? 0;
    return value > 0 ? [{ kind: 'mal', value, votes: readOptionalNumber(raw.scored_by) ?? 0 }] : [];
}

/** The anime entries of one relation kind; manga and entries without a valid id are left out. */
function linksOf(raw: Raw, relation: string): AnimeLink[] {
    const groups = readList(raw.relations, (g) => (readString(at(g, 'relation')) === relation ? at(g, 'entry') : undefined));
    return groups.flatMap((entries) =>
        readList(entries, (e): AnimeLink | undefined => {
            const malId = positiveId(at(e, 'mal_id'));
            return malId && readString(at(e, 'type')) === 'anime' ? { malId, mediaType: readString(at(e, 'media_type')) } : undefined;
        }),
    );
}

function relationsOf(raw: Raw): AnimeRelations {
    return { mediaType: readString(raw.type), prequels: linksOf(raw, 'Prequel'), sequels: linksOf(raw, 'Sequel') };
}

function mapAnime(raw: Raw, hit: MediaHit): MediaDetails {
    const episodes = readOptionalNumber(raw.episodes) ?? 0;
    const details = detailsOf(hit, {
        url: httpsOrEmpty(readString(raw.url)),
        runtime: parseDuration(raw.duration),
        // an anime entry is one season on MyAnimeList; the gateway joins the parts of a series
        seasons: episodes > 0 ? [{ number: 1, name: 'Season 1', episodes, releaseDate: hit.releaseDate, malId: hit.malId }] : [],
        studio: creditNames(readList(raw.studios, (s) => readString(at(s, 'name')))),
        trailerUrl: trailerOf(raw),
        ratings: ratingsOf(raw),
    });
    return { ...details, anime: relationsOf(raw) };
}

/** The full record with its relations; null when the endpoint does not know the id. */
export async function tenraiDetails(http: Http, ep: TenraiEndpoint, malId: number): Promise<MediaDetails | null> {
    if (!positiveId(malId)) return null;
    const raw = readRecord(at(await missingAsNull(fetchJson(http, ep, `/anime/${malId}/full`)), 'data'));
    const hit = hitOfRaw(raw);
    return hit ? mapAnime(raw, hit) : null;
}

const MANGA_KINDS: Record<string, SourceKind> = {
    Manga: 'Manga', Manhwa: 'Manhwa', Manhua: 'Manhua', 'One-shot': 'One-shot', Doujin: 'Doujinshi',
};
const NOVEL_TYPES = new Set(['Novel', 'Light Novel']);

function comicHitOfRaw(raw: Raw): ComicHit | undefined {
    const malId = positiveId(raw.mal_id);
    const type = readString(raw.type);
    if (!malId || NOVEL_TYPES.has(type)) return undefined;
    return {
        source: 'tenrai', malId, comicVineId: 0, wikidataId: '',
        title: readString(raw.title_english) || readString(raw.title),
        authors: creditNames(readList(raw.authors, (a) => readString(at(a, 'name')))),
        year: startYear(datePart(at(raw.published, 'from'))),
        coverUrl: posterOf(raw),
        kind: MANGA_KINDS[type] ?? '',
    };
}

/** One page of manga hits; novels are dropped. */
export async function searchTenraiManga(http: Http, ep: TenraiEndpoint, query: string): Promise<ComicHit[]> {
    const json = await fetchJson(http, ep, `/manga?q=${encodeURIComponent(query)}&limit=${PAGE_SIZE}&sfw=false`);
    return readList(at(json, 'data'), (row) => comicHitOfRaw(readRecord(row))).slice(0, SEARCH_LIMIT);
}

/** The full manga record; null when the endpoint does not know the id. Open totals read as 0. */
export async function tenraiMangaDetails(http: Http, ep: TenraiEndpoint, malId: number): Promise<ComicDetails | null> {
    if (!positiveId(malId)) return null;
    const raw = readRecord(at(await missingAsNull(fetchJson(http, ep, `/manga/${malId}`)), 'data'));
    const hit = comicHitOfRaw(raw);
    if (!hit) return null;
    return {
        ...hit,
        url: httpsOrEmpty(readString(raw.url)),
        releaseDate: datePart(at(raw.published, 'from')),
        totalChapters: readOptionalNumber(raw.chapters) ?? 0,
        totalVolumes: readOptionalNumber(raw.volumes) ?? 0,
        publisher: readString(at(raw.serializations, 0, 'name')),
    };
}

/** Throws unless the endpoint answers in the Jikan v4 schema. */
export async function testTenrai(http: Http, ep: TenraiEndpoint): Promise<void> {
    const json = await fetchJson(http, ep, '/anime/1');
    if (at(json, 'data', 'mal_id') !== 1) throw new ApiError('tenrai', 'parse', 'tenrai endpoint does not answer in the Jikan v4 schema');
}
