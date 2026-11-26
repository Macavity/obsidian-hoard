import type { Http } from './http';
import { getJson, missingAsNull } from './http';
import { httpsOrEmpty } from './httpsUrl';
import type { MediaDetails, MediaHit, SourceRating, SourceSeason } from './mediaTypes';
import {
    creditNames, datePart, detailsOf, hitOf, imdbUrl, isImdbId, positiveId, SEARCH_LIMIT, startYear, youtubeUrl,
} from './fields';
import { at, readList, readOptionalNumber, readRecord, readString, readStringList } from '../domain/read';

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';

export type CinemetaKind = 'movie' | 'series';
type Raw = Record<string, unknown>;

/** "49 min" -> 49, "2h 5min" -> 125, anything else -> 0. */
function parseRuntime(v: unknown): number {
    const m = /^\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*min)?\s*$/i.exec(readString(v));
    return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : 0;
}

function hitOfRaw(raw: Raw, kind: CinemetaKind): MediaHit | null {
    const id = readString(raw.id);
    if (!isImdbId(id)) return null;
    return hitOf('cinemeta', kind, {
        imdbId: id,
        tmdbId: positiveId(raw.moviedb_id),
        title: readString(raw.name),
        // search rows carry only releaseInfo ("1999", "2008–2013"): keep the start year
        releaseDate: datePart(raw.released) || startYear(raw.releaseInfo),
        posterUrl: httpsOrEmpty(readString(raw.poster)),
    });
}

export async function searchCinemeta(http: Http, kind: CinemetaKind, query: string): Promise<MediaHit[]> {
    const url = `${CINEMETA_BASE}/catalog/${kind}/top/search=${encodeURIComponent(query)}.json`;
    const json = await getJson(http, 'cinemeta', url);
    return readList(at(json, 'metas'), (entry) => hitOfRaw(readRecord(entry), kind) ?? undefined).slice(0, SEARCH_LIMIT);
}

/** Episodes per season (specials and season 0 left out); a season starts with its first aired episode. */
function buildSeasons(videos: unknown): SourceSeason[] {
    const seasons = new Map<number, { episodes: number; releaseDate: string }>();
    for (const v of readList(videos, (item) => item)) {
        const n = readOptionalNumber(at(v, 'season'));
        if (n === undefined || !Number.isInteger(n) || n < 1) continue;
        const released = datePart(at(v, 'released'));
        const seen = seasons.get(n) ?? { episodes: 0, releaseDate: released };
        if (released && (!seen.releaseDate || released < seen.releaseDate)) seen.releaseDate = released;
        seen.episodes += 1;
        seasons.set(n, seen);
    }
    return [...seasons.entries()].sort((a, b) => a[0] - b[0]).map(([n, s]) => ({ number: n, name: `Season ${n}`, ...s }));
}

/** The first YouTube trailer, from `trailers` or else `trailerStreams`. */
function trailerOf(raw: Raw): string {
    const fromTrailers = readList(raw.trailers, (t) => (readString(at(t, 'type')) === 'Trailer' ? readString(at(t, 'source')) : undefined));
    const fromStreams = readList(raw.trailerStreams, (t) => readString(at(t, 'ytId')));
    return [...fromTrailers, ...fromStreams].map(youtubeUrl).find((url) => url !== '') ?? '';
}

/** Cinemeta sends the IMDb rating as text and no vote count. */
function ratingsOf(raw: Raw): SourceRating[] {
    const value = Number.parseFloat(readString(raw.imdbRating));
    return value > 0 ? [{ kind: 'imdb', value, votes: 0 }] : [];
}

/**
 * Cinemeta answers an IMDb id requested under the wrong kind with an unrelated title
 * (a movie for a series id, a foreign series for a movie id). Genuine records always carry a
 * top-level `year`; the foreign ones only have `releaseInfo`. No year means not our record.
 */
function mapMeta(json: unknown, kind: CinemetaKind): MediaDetails | null {
    const raw = readRecord(at(json, 'meta'));
    const hit = hitOfRaw(raw, kind);
    if (!hit || !readString(raw.year)) return null;
    return detailsOf(hit, {
        url: imdbUrl(hit.imdbId),
        runtime: parseRuntime(raw.runtime),
        seasons: kind === 'series' ? buildSeasons(raw.videos) : [],
        director: creditNames(readStringList(raw.director)),
        cast: creditNames(readStringList(raw.cast)),
        trailerUrl: trailerOf(raw),
        ratings: ratingsOf(raw),
    });
}

/** The full record; null when Cinemeta does not know the id under this kind. */
export async function cinemetaDetails(http: Http, kind: CinemetaKind, imdbId: string): Promise<MediaDetails | null> {
    if (!isImdbId(imdbId)) return null;
    const json = await missingAsNull(getJson(http, 'cinemeta', `${CINEMETA_BASE}/meta/${kind}/${imdbId}.json`));
    return json === null ? null : mapMeta(json, kind);
}
