import type { ApiSource } from './apiError';
import type { MediaDetails, MediaHit, MediaKind } from './mediaTypes';
import { readString } from '../domain/read';

/** Hits per search call (three rows of nine). */
export const SEARCH_LIMIT = 27;
const CREDITS_LIMIT = 10;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,}$/;
const YOUTUBE_IN_LINK = /(?:[?&]v=|\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{6,})/;

/** A watch link from a bare video id or any YouTube link; '' when none is in it. */
export function youtubeUrl(raw: string): string {
    const id = YOUTUBE_ID.test(raw) ? raw : (YOUTUBE_IN_LINK.exec(raw)?.[1] ?? '');
    return id ? `https://www.youtube.com/watch?v=${id}` : '';
}

/** `YYYY-MM-DD` from the start of a date or timestamp; '' otherwise. */
export function datePart(v: unknown): string {
    const head = readString(v).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(head) ? head : '';
}

/** The leading year of "1999" or "2008–2013"; '' otherwise. */
export function startYear(v: unknown): string {
    return /^(\d{4})/.exec(readString(v))?.[1] ?? '';
}

/** Trimmed, without placeholders and repeats, at most ten. */
export function creditNames(names: readonly string[]): string[] {
    const clean = names.map((n) => n.trim()).filter((n) => n !== '' && n !== 'N/A');
    return [...new Set(clean)].slice(0, CREDITS_LIMIT);
}

export const isImdbId = (id: string): boolean => /^tt\d+$/.test(id);
export const imdbUrl = (imdbId: string): string => `https://www.imdb.com/title/${imdbId}/`;

/** A numeric id as the services send it; 0 when it is none. */
export function positiveId(v: unknown): number {
    return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0;
}

export function hitOf(source: ApiSource, kind: MediaKind, fields: Partial<MediaHit>): MediaHit {
    return { source, kind, imdbId: '', tmdbId: 0, malId: 0, title: '', releaseDate: '', posterUrl: '', ...fields };
}

export function detailsOf(hit: MediaHit, fields: Partial<Omit<MediaDetails, keyof MediaHit>>): MediaDetails {
    return {
        ...hit,
        url: '', runtime: 0, seasons: [], director: [], cast: [], studio: [], trailerUrl: '', ratings: [],
        ...fields,
    };
}
