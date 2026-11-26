import { ApiError } from './apiError';
import type { Http } from './http';
import { getJson, missingAsNull } from './http';
import type { MediaDetails, MediaHit, SourceSeason } from './mediaTypes';
import { creditNames, datePart, detailsOf, hitOf, imdbUrl, isImdbId, positiveId, SEARCH_LIMIT, youtubeUrl } from './fields';
import { at, readList, readOptionalNumber, readRecord, readString } from '../domain/read';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/w342';

export type TmdbKind = 'movie' | 'series';
type Raw = Record<string, unknown>;

export interface TmdbCollection {
    id: number;
    name: string;
    overview: string;
    posterUrl: string;
    parts: { tmdbId: number; title: string; releaseDate: string; posterUrl: string }[];
}

const pathOf = (kind: TmdbKind): string => (kind === 'movie' ? 'movie' : 'tv');

/** The key goes as a bearer header to TMDB only, never into the address. */
function fetchJson(http: Http, key: string, path: string): Promise<unknown> {
    const token = key.trim();
    if (!token) return Promise.reject(new ApiError('tmdb', 'no-key', 'tmdb needs a key'));
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
    return getJson(http, 'tmdb', `${TMDB_BASE}${path}`, { headers, credentialSent: true });
}

function imageOf(path: unknown): string {
    const p = readString(path);
    return p.startsWith('/') ? `${IMAGE_BASE}${p}` : '';
}

const names = (list: unknown): string[] => creditNames(readList(list, (item) => readString(at(item, 'name'))));

function hitOfRaw(raw: Raw, kind: TmdbKind): MediaHit | undefined {
    const tmdbId = positiveId(raw.id);
    if (!tmdbId) return undefined;
    return hitOf('tmdb', kind, {
        tmdbId,
        title: readString(raw.title) || readString(raw.name),
        releaseDate: datePart(raw.release_date) || datePart(raw.first_air_date),
        posterUrl: imageOf(raw.poster_path),
    });
}

export async function searchTmdb(http: Http, key: string, kind: TmdbKind, query: string): Promise<MediaHit[]> {
    const hits: MediaHit[] = [];
    for (let page = 1; hits.length < SEARCH_LIMIT; page++) {
        const json = await fetchJson(http, key, `/search/${pathOf(kind)}?query=${encodeURIComponent(query)}&page=${page}`);
        hits.push(...readList(at(json, 'results'), (row) => hitOfRaw(readRecord(row), kind)));
        if (page >= (readOptionalNumber(at(json, 'total_pages')) ?? 0)) break;
    }
    return hits.slice(0, SEARCH_LIMIT);
}

/** Official YouTube trailer, then any YouTube trailer, then a teaser. */
function trailerOf(raw: Raw): string {
    const videos = readList(at(raw, 'videos', 'results'), (v) => readRecord(v)).filter((v) => v.site === 'YouTube');
    const pick = videos.find((v) => v.type === 'Trailer' && v.official === true)
        ?? videos.find((v) => v.type === 'Trailer')
        ?? videos.find((v) => v.type === 'Teaser');
    return pick ? youtubeUrl(readString(pick.key)) : '';
}

const crewDirectors = (raw: Raw): string[] =>
    creditNames(readList(at(raw, 'credits', 'crew'), (c) => (at(c, 'job') === 'Director' ? readString(at(c, 'name')) : undefined)));

function tvSeasons(raw: Raw): SourceSeason[] {
    return readList(raw.seasons, (s) => {
        const n = readOptionalNumber(at(s, 'season_number')) ?? 0;
        if (n < 1) return undefined;
        return {
            number: n,
            name: readString(at(s, 'name')) || `Season ${n}`,
            episodes: readOptionalNumber(at(s, 'episode_count')) ?? 0,
            releaseDate: datePart(at(s, 'air_date')),
        };
    });
}

/** What differs between a movie and a series record. */
function kindFields(raw: Raw, kind: TmdbKind): Partial<MediaDetails> {
    const companies = names(raw.production_companies);
    if (kind === 'movie') {
        return { runtime: readOptionalNumber(raw.runtime) ?? 0, director: crewDirectors(raw), studio: companies };
    }
    const networks = names(raw.networks);
    const creators = names(raw.created_by);
    return {
        runtime: readOptionalNumber(at(raw, 'episode_run_time', 0)) ?? 0,
        seasons: tvSeasons(raw),
        director: creators.length > 0 ? creators : crewDirectors(raw),
        studio: networks.length > 0 ? networks : companies,
    };
}

function mapDetails(raw: Raw, kind: TmdbKind, hit: MediaHit): MediaDetails {
    const imdb = readString(at(raw, 'external_ids', 'imdb_id')) || readString(raw.imdb_id);
    const imdbId = isImdbId(imdb) ? imdb : '';
    return detailsOf({ ...hit, imdbId }, {
        url: imdbId ? imdbUrl(imdbId) : `https://www.themoviedb.org/${pathOf(kind)}/${hit.tmdbId}`,
        cast: names(at(raw, 'credits', 'cast')),
        trailerUrl: trailerOf(raw),
        ...kindFields(raw, kind),
    });
}

/** The full record with credits, studio and trailer; null when TMDB does not know the id. */
export async function tmdbDetails(http: Http, key: string, kind: TmdbKind, tmdbId: number): Promise<MediaDetails | null> {
    if (!positiveId(tmdbId)) return null;
    const path = `/${pathOf(kind)}/${tmdbId}?append_to_response=videos,credits,external_ids`;
    const raw = readRecord(await missingAsNull(fetchJson(http, key, path)));
    const hit = hitOfRaw(raw, kind);
    return hit ? mapDetails(raw, kind, hit) : null;
}

/** Which TMDB record an IMDb id belongs to; null when none. */
export async function tmdbFindByImdb(http: Http, key: string, imdbId: string): Promise<{ kind: TmdbKind; tmdbId: number } | null> {
    if (!isImdbId(imdbId)) return null;
    const json = await missingAsNull(fetchJson(http, key, `/find/${imdbId}?external_source=imdb_id`));
    const movieId = positiveId(at(json, 'movie_results', 0, 'id'));
    if (movieId) return { kind: 'movie', tmdbId: movieId };
    const tvId = positiveId(at(json, 'tv_results', 0, 'id'));
    return tvId ? { kind: 'series', tmdbId: tvId } : null;
}

/** The collection a movie belongs to; 0 = none. */
export async function tmdbCollectionOf(http: Http, key: string, movieId: number): Promise<number> {
    if (!positiveId(movieId)) return 0;
    const json = await missingAsNull(fetchJson(http, key, `/movie/${movieId}`));
    return positiveId(at(json, 'belongs_to_collection', 'id'));
}

export async function tmdbCollection(http: Http, key: string, id: number): Promise<TmdbCollection | null> {
    if (!positiveId(id)) return null;
    const raw = readRecord(await missingAsNull(fetchJson(http, key, `/collection/${id}`)));
    if (!positiveId(raw.id)) return null;
    return {
        id: positiveId(raw.id),
        name: readString(raw.name),
        overview: readString(raw.overview),
        posterUrl: imageOf(raw.poster_path),
        parts: readList(raw.parts, (p) => {
            const hit = hitOfRaw(readRecord(p), 'movie');
            return hit && { tmdbId: hit.tmdbId, title: hit.title, releaseDate: hit.releaseDate, posterUrl: hit.posterUrl };
        }),
    };
}

/** Throws an ApiError unless the key reads a known movie. */
export async function testTmdbKey(http: Http, key: string): Promise<void> {
    const json = await fetchJson(http, key, '/movie/550');
    if (!positiveId(at(json, 'id'))) throw new ApiError('tmdb', 'parse', 'tmdb answered without a movie');
}
