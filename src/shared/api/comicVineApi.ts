/*
 * Comic Vine API contract (from https://comicvine.gamespot.com/api/documentation and the terms on
 * https://comicvine.gamespot.com/api; the page does not cover everything, see "unverified").
 *
 * - Base: https://comicvine.gamespot.com/api/. Every call carries `api_key` and `format=json`; the key
 *   is part of the request address by the provider's design. `field_list` (comma list) trims the payload.
 * - Search: GET search/?query=...&resources=volume. Comic Vine calls a series a "volume". Default page
 *   size is 10, paging by `offset`. Results carry `resource_type`.
 * - Detail: GET volume/4050-<id>/ (4050 is the volume type prefix of an id; 4010 is a publisher). `results`
 *   is one object. A search result and a detail share the field names: `id`, `name`, `start_year` (string),
 *   `count_of_issues`, `publisher` ({ name }), `image` ({ super_url, original_url, ... }),
 *   `site_detail_url`, `first_issue`, `person_credits` ({ name, role }).
 * - Envelope: `error` (text), `status_code`, `number_of_total_results`, `number_of_page_results`,
 *   `limit`, `offset`, `results`. Status codes: 1 OK, 100 invalid key, 101 object not found, 102 URL
 *   format error, 103 jsonp needs json_callback, 104 filter error, 105 subscriber-only video.
 * - Limit: officially 200 requests per resource per hour, plus velocity detection against bursts
 *   (about one request per second is the usual client pace). A blocked request is reported with HTTP 420.
 * - Headers: the documentation names no required header; a descriptive User-Agent is good practice.
 *
 * Unverified against the live API (no key was available): the HTTP status that accompanies each status
 * code (read here from both the status and the body), the exact status_code of a rate limit (107 is
 * assumed), the shape of `person_credits` and whether a volume detail lists it, and whether a full
 * date exists for a volume (only `first_issue.cover_date` is read, when present).
 */
import { ApiError } from './apiError';
import type { ComicDetails, ComicHit } from './comicTypes';
import { datePart, positiveId, startYear } from './fields';
import type { Http } from './http';
import { getJson, missingAsNull } from './http';
import { httpsOrEmpty } from './httpsUrl';
import { at, readList, readRecord, readString } from '../domain/read';

const BASE = 'https://comicvine.gamespot.com/api/';
const VOLUME_PREFIX = '4050-';
/** HTTP status Comic Vine uses when velocity detection blocks a request. */
const BLOCKED_STATUS = 420;
/** The search's page size: 10 is the default and the most the service gives. */
const SEARCH_LIMIT = 10;
const CREATOR_ROLES = /\b(writer|artist|penciler|penciller|creator)\b/i;

type Raw = Record<string, unknown>;

const SEARCH_FIELDS = 'id,name,start_year,image,publisher,count_of_issues';
const DETAIL_FIELDS = `${SEARCH_FIELDS},site_detail_url,first_issue,person_credits`;

/** The key goes into the query to Comic Vine only; errors never carry the address. */
async function fetchJson(http: Http, key: string, path: string, params: Record<string, string>): Promise<unknown> {
    const query = new URLSearchParams({ ...params, api_key: key.trim(), format: 'json' }).toString();
    try {
        return await getJson(http, 'comicvine', `${BASE}${path}?${query}`, { credentialSent: true });
    } catch (err) {
        if (err instanceof ApiError && err.status === BLOCKED_STATUS) {
            throw new ApiError('comicvine', 'rate-limited', 'comicvine blocked the request', { status: err.status });
        }
        throw err;
    }
}

/** The envelope's `status_code` as an error; 1 and a missing code are fine. */
function checkEnvelope(json: unknown): Raw {
    const raw = readRecord(json);
    const code = raw.status_code;
    if (code === undefined || code === 1) return raw;
    const providerMessage = readString(raw.error);
    if (code === 100) throw new ApiError('comicvine', 'auth', 'comicvine rejected the key', { providerMessage });
    if (code === 101) throw new ApiError('comicvine', 'not-found', 'comicvine has no such object', { providerMessage });
    if (code === 107) throw new ApiError('comicvine', 'rate-limited', 'comicvine limit reached', { providerMessage });
    throw new ApiError('comicvine', 'http', 'comicvine reported an error', { providerMessage });
}

/** A request without a usable key is never sent. */
const hasKey = (key: string): boolean => key.trim() !== '';

async function answer(http: Http, key: string, path: string, params: Record<string, string>): Promise<Raw | null> {
    return missingAsNull(fetchJson(http, key, path, params).then(checkEnvelope));
}

function coverOf(image: unknown): string {
    const raw = readRecord(image);
    for (const field of ['super_url', 'original_url', 'medium_url', 'small_url']) {
        const url = httpsOrEmpty(readString(raw[field]));
        if (url) return url;
    }
    return '';
}

function hitOfRaw(raw: Raw): ComicHit | undefined {
    const comicVineId = positiveId(raw.id);
    const title = readString(raw.name).trim();
    if (comicVineId === 0 || title === '') return undefined;
    return {
        source: 'comicvine', malId: 0, comicVineId, wikidataId: '', title, authors: [],
        year: startYear(raw.start_year), coverUrl: coverOf(raw.image), kind: 'Comic',
    };
}

export async function searchComicVine(http: Http, key: string, query: string): Promise<ComicHit[]> {
    if (!hasKey(key)) return [];
    const params = { query, resources: 'volume', field_list: SEARCH_FIELDS, limit: String(SEARCH_LIMIT) };
    const raw = await answer(http, key, 'search/', params);
    return readList(raw?.results, (row) => hitOfRaw(readRecord(row)));
}

/** People who wrote, drew or created the volume, once each; [] when the API lists none. */
function authorsOf(raw: Raw): string[] {
    const credits = readList(raw.person_credits, (p) => readRecord(p));
    const names = credits.filter((p) => CREATOR_ROLES.test(readString(p.role))).map((p) => readString(p.name).trim());
    return [...new Set(names.filter((n) => n !== ''))];
}

/** The full record of a volume; null when Comic Vine does not know the id. */
export async function comicVineDetails(http: Http, key: string, volumeId: number): Promise<ComicDetails | null> {
    if (!hasKey(key) || positiveId(volumeId) === 0) return null;
    const envelope = await answer(http, key, `volume/${VOLUME_PREFIX}${volumeId}/`, { field_list: DETAIL_FIELDS });
    const raw = readRecord(envelope?.results);
    const hit = hitOfRaw(raw);
    if (!hit) return null;
    return {
        ...hit,
        authors: authorsOf(raw),
        url: httpsOrEmpty(readString(raw.site_detail_url)),
        releaseDate: datePart(at(raw, 'first_issue', 'cover_date')),
        totalChapters: positiveId(raw.count_of_issues),
        totalVolumes: 0,
        publisher: readString(at(raw, 'publisher', 'name')).trim(),
    };
}

/** "ok" when the key reads, "invalid" when Comic Vine rejects it or none is set, "failed" for anything else. */
export async function pingComicVine(http: Http, key: string): Promise<'ok' | 'invalid' | 'failed'> {
    if (!hasKey(key)) return 'invalid';
    try {
        await answer(http, key, 'search/', { query: 'saga', resources: 'volume', field_list: 'id', limit: '1' });
        return 'ok';
    } catch (err) {
        return err instanceof ApiError && err.reason === 'auth' ? 'invalid' : 'failed';
    }
}
