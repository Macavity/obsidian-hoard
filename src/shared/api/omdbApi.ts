import { ApiError } from './apiError';
import type { Http } from './http';
import { getJson } from './http';
import { httpsOrEmpty } from './httpsUrl';
import type { MediaDetails, MediaHit, SourceRating, SourceSeason } from './mediaTypes';
import { creditNames, datePart, detailsOf, hitOf, imdbUrl, isImdbId, SEARCH_LIMIT, startYear } from './fields';
import { at, readList, readRecord, readString } from '../domain/read';

const OMDB_BASE = 'https://www.omdbapi.com/';
const PAGE_SIZE = 10;
/** OMDb needs one request per season; a bound on that fan-out. */
const MAX_SEASONS = 40;

export type OmdbKind = 'movie' | 'series';
type Raw = Record<string, unknown>;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * OMDb reports some failures as 200 with `Response: "False"`. A key or limit problem throws;
 * anything else ("Movie not found!", "Incorrect IMDb ID.") is a miss and yields null.
 */
function answerOf(json: unknown): Raw | null {
    const raw = readRecord(json);
    if (raw.Response !== 'False') return raw;
    const message = readString(raw.Error);
    if (/limit/i.test(message)) throw new ApiError('omdb', 'rate-limited', 'omdb limit reached', { providerMessage: message });
    if (/key/i.test(message)) throw new ApiError('omdb', 'auth', 'omdb rejected the key', { providerMessage: message });
    return null;
}

/** The key goes into the query to OMDb only; errors never carry the address. */
function fetchJson(http: Http, key: string, params: Record<string, string>): Promise<unknown> {
    const apikey = key.trim();
    if (!apikey) return Promise.reject(new ApiError('omdb', 'no-key', 'omdb needs a key'));
    const query = new URLSearchParams({ ...params, apikey }).toString().replace(/\+/g, '%20');
    return getJson(http, 'omdb', `${OMDB_BASE}?${query}`, { credentialSent: true });
}

async function fetchAnswer(http: Http, key: string, params: Record<string, string>): Promise<Raw | null> {
    return answerOf(await fetchJson(http, key, params));
}

const present = (v: unknown): string => {
    const s = readString(v).trim();
    return s === 'N/A' ? '' : s;
};

function hitOfRaw(raw: Raw, kind: OmdbKind): MediaHit | undefined {
    const imdbId = readString(raw.imdbID);
    if (!isImdbId(imdbId)) return undefined;
    return hitOf('omdb', kind, {
        imdbId,
        title: readString(raw.Title),
        releaseDate: startYear(raw.Year),
        posterUrl: httpsOrEmpty(present(raw.Poster)),
    });
}

export async function searchOmdb(http: Http, key: string, kind: OmdbKind, query: string): Promise<MediaHit[]> {
    const hits: MediaHit[] = [];
    for (let page = 1; hits.length < SEARCH_LIMIT; page++) {
        const answer = await fetchAnswer(http, key, { s: query, type: kind, page: String(page) });
        const rows = readList(answer?.Search, (row) => readRecord(row));
        hits.push(...rows.flatMap((row) => hitOfRaw(row, kind) ?? []));
        if (rows.length < PAGE_SIZE) break;
    }
    return hits.slice(0, SEARCH_LIMIT);
}

/** "31 Mar 1999" -> "1999-03-31"; '' otherwise. */
function isoDate(v: unknown): string {
    const m = /^(\d{2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(readString(v));
    const month = m ? MONTHS.indexOf(m[2] ?? '') + 1 : 0;
    return m && month > 0 ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1]}` : '';
}

const csv = (v: unknown): string[] => creditNames(present(v).split(','));

/** OMDb has no director for a series: its writers, without "(creator)" notes, stand in. */
function directorsOf(raw: Raw, kind: OmdbKind): string[] {
    const writers = kind === 'series' ? csv(present(raw.Writer).replace(/\s*\([^)]*\)/g, '')) : [];
    return writers.length > 0 ? writers : csv(raw.Director);
}

function ratingsOf(raw: Raw): SourceRating[] {
    const ratings: SourceRating[] = [];
    const imdb = Number.parseFloat(present(raw.imdbRating));
    if (imdb > 0) ratings.push({ kind: 'imdb', value: imdb, votes: Number(present(raw.imdbVotes).replace(/\D/g, '')) || 0 });
    const rt = readList(raw.Ratings, (r) => (at(r, 'Source') === 'Rotten Tomatoes' ? readString(at(r, 'Value')) : undefined))[0];
    const rtValue = Number.parseInt(rt ?? '', 10);
    if (rtValue > 0) ratings.push({ kind: 'rt', value: rtValue, votes: 0 });
    return ratings;
}

/** Seasons 1..totalSeasons, one request each; a miss ends the list, a failure fails the record. */
async function seasonsOf(http: Http, key: string, imdbId: string, total: number): Promise<SourceSeason[]> {
    const seasons: SourceSeason[] = [];
    for (let n = 1; n <= Math.min(total, MAX_SEASONS); n++) {
        const answer = await fetchAnswer(http, key, { i: imdbId, Season: String(n) });
        if (!answer) break;
        const episodes = readList(answer.Episodes, (e) => readRecord(e));
        seasons.push({ number: n, name: `Season ${n}`, episodes: episodes.length, releaseDate: datePart(present(episodes[0]?.Released)) });
    }
    return seasons;
}

/**
 * The full record, movie or series as OMDb says; null when OMDb does not know the id. A series costs one more
 * request per season, so its seasons are read only when `needSeasons` says no other source has them.
 */
export async function omdbDetails(http: Http, key: string, imdbId: string, needSeasons: () => Promise<boolean> = () => Promise.resolve(true)): Promise<MediaDetails | null> {
    if (!isImdbId(imdbId)) return null;
    const raw = await fetchAnswer(http, key, { i: imdbId });
    const kind: OmdbKind = raw?.Type === 'series' ? 'series' : 'movie';
    const hit = raw && hitOfRaw(raw, kind);
    if (!raw || !hit) return null;
    const totalSeasons = Number.parseInt(present(raw.totalSeasons), 10) || 0;
    return detailsOf({ ...hit, releaseDate: isoDate(raw.Released) || hit.releaseDate }, {
        url: imdbUrl(imdbId),
        runtime: Number.parseInt(present(raw.Runtime), 10) || 0,
        seasons: kind === 'series' && totalSeasons > 0 && (await needSeasons()) ? await seasonsOf(http, key, imdbId, totalSeasons) : [],
        director: directorsOf(raw, kind),
        cast: csv(raw.Actors),
        ratings: ratingsOf(raw),
    });
}

/** Throws an ApiError unless the key reads a known title. */
export async function testOmdbKey(http: Http, key: string): Promise<void> {
    const json = await fetchJson(http, key, { i: 'tt0111161' });
    if (answerOf(json) === null) {
        throw new ApiError('omdb', 'http', 'omdb answered without a title', { providerMessage: readString(at(json, 'Error')) });
    }
}
