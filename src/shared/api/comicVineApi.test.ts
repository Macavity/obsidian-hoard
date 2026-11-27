import { describe, expect, it } from 'vitest';
import { ApiError } from './apiError';
import { comicVineDetails, pingComicVine, searchComicVine } from './comicVineApi';
import { fakeHttp } from './fixtures/fakeHttp';
import search from './fixtures/comicvine-search.json';
import volume from './fixtures/comicvine-volume.json';
import invalidKey from './fixtures/comicvine-invalid-key.json';

const fixtureHttp = (body: unknown, status = 200) => fakeHttp([['comicvine.gamespot.com', { body, status }]]);
const notFound = { error: 'Object Not Found', status_code: 101, number_of_total_results: 0, results: [] };

describe('searchComicVine', () => {
    it('maps a volume hit', async () => {
        const http = fixtureHttp(search);
        const hits = await searchComicVine(http, 'k&y', 'saga');
        expect(hits[0]).toEqual({
            source: 'comicvine', malId: 0, comicVineId: 46568, wikidataId: '', title: 'Saga', authors: [], year: '2012',
            coverUrl: 'https://comicvine.gamespot.com/a/uploads/scale_large/saga.jpg', kind: 'Comic',
        });
        expect(hits).toHaveLength(3);
        const url = new URL(http.calls[0]?.url ?? '');
        expect(url.pathname).toBe('/api/search/');
        expect(url.searchParams.get('resources')).toBe('volume');
        expect(url.searchParams.get('query')).toBe('saga');
        expect(url.searchParams.get('format')).toBe('json');
        expect(url.searchParams.get('api_key')).toBe('k&y');
    });

    it('drops a cover that is not https and tolerates missing fields', async () => {
        const hits = await searchComicVine(fixtureHttp(search), 'k', 'saga');
        expect(hits[1]?.coverUrl).toBe('');
        expect(hits[2]).toMatchObject({ comicVineId: 91001, year: '', coverUrl: '' });
    });

    it('answers an empty list for no result and for a malformed body', async () => {
        expect(await searchComicVine(fixtureHttp({ status_code: 1, results: [] }), 'k', 'x')).toEqual([]);
        expect(await searchComicVine(fixtureHttp({ status_code: 1, results: 'nope' }), 'k', 'x')).toEqual([]);
        expect(await searchComicVine(fixtureHttp([1, 2]), 'k', 'x')).toEqual([]);
        expect(await searchComicVine(fixtureHttp({ status_code: 1, results: [null, 7, { name: 'no id' }] }), 'k', 'x')).toEqual([]);
    });
});

describe('comicVineDetails', () => {
    it('reads the issue count as chapters, the publisher and the site url', async () => {
        const http = fixtureHttp(volume);
        expect(await comicVineDetails(http, 'k', 46568)).toMatchObject({
            source: 'comicvine', comicVineId: 46568, title: 'Saga', kind: 'Comic', year: '2012', releaseDate: '',
            totalChapters: 54, totalVolumes: 0, publisher: 'Image', malId: 0, wikidataId: '',
            url: 'https://comicvine.gamespot.com/saga/4050-46568/',
            coverUrl: 'https://comicvine.gamespot.com/a/uploads/scale_large/saga.jpg',
        });
        expect(new URL(http.calls[0]?.url ?? '').pathname).toBe('/api/volume/4050-46568/');
    });

    it('lists creators by role, once each', async () => {
        const details = await comicVineDetails(fixtureHttp(volume), 'k', 46568);
        expect(details?.authors).toEqual(['Brian K. Vaughan', 'Fiona Staples']);
    });

    it('has no authors when the API lists no people, and a release date only when complete', async () => {
        const bare = { status_code: 1, results: { id: 5, name: 'X', start_year: '1999', first_issue: { cover_date: '1999-03-01' } } };
        expect(await comicVineDetails(fixtureHttp(bare), 'k', 5)).toMatchObject({ authors: [], releaseDate: '1999-03-01', year: '1999', totalChapters: 0 });
        const partial = { status_code: 1, results: { id: 5, name: 'X', first_issue: { cover_date: '1999-03' } } };
        expect(await comicVineDetails(fixtureHttp(partial), 'k', 5)).toMatchObject({ releaseDate: '' });
    });

    it('answers null for an unknown volume, in the body or as 404', async () => {
        expect(await comicVineDetails(fixtureHttp(notFound), 'k', 1)).toBeNull();
        expect(await comicVineDetails(fixtureHttp(notFound, 404), 'k', 1)).toBeNull();
        expect(await comicVineDetails(fixtureHttp({ status_code: 1, results: [] }), 'k', 1)).toBeNull();
        expect(await comicVineDetails(fixtureHttp({}), 'k', 1)).toBeNull();
        expect(await comicVineDetails(fixtureHttp(volume), 'k', 0)).toBeNull();
    });
});

describe('errors', () => {
    it('classifies an invalid key in the body and as 401', async () => {
        await expect(searchComicVine(fixtureHttp(invalidKey), 'k', 'x')).rejects.toMatchObject({ source: 'comicvine', reason: 'auth' });
        await expect(searchComicVine(fixtureHttp(invalidKey, 401), 'k', 'x')).rejects.toMatchObject({ reason: 'auth' });
    });

    it('classifies a rate limit and a server failure', async () => {
        await expect(searchComicVine(fixtureHttp({}, 420), 'k', 'x')).rejects.toMatchObject({ reason: 'rate-limited' });
        await expect(searchComicVine(fixtureHttp({}, 429), 'k', 'x')).rejects.toMatchObject({ reason: 'rate-limited' });
        await expect(searchComicVine(fixtureHttp({}, 503), 'k', 'x')).rejects.toMatchObject({ reason: 'server' });
        await expect(comicVineDetails(fixtureHttp({ status_code: 107, error: 'Rate limit exceeded' }), 'k', 1)).rejects.toMatchObject({ reason: 'rate-limited' });
        await expect(searchComicVine(fixtureHttp({ status_code: 102, error: 'URL Format Error' }), 'k', 'x')).rejects.toMatchObject({ reason: 'http' });
    });

    it('never puts the key or the address into an error', async () => {
        const down = () => Promise.reject(new Error('boom https://comicvine.gamespot.com/api/search/?api_key=SECRET'));
        const transports = [fixtureHttp(invalidKey), fixtureHttp({}, 401), fixtureHttp({}, 420), fixtureHttp({}, 500), fakeHttp([['comicvine', { text: '<html>' }]]), down];
        for (const http of transports) {
            const err = await searchComicVine(http, 'SECRET', 'x').then(() => new Error('no error'), (e: unknown) => e);
            expect(err).toBeInstanceOf(ApiError);
            const dump = JSON.stringify({ ...Object(err), message: err instanceof Error ? err.message : '' });
            expect(dump).not.toContain('SECRET');
            expect(dump).not.toContain('api_key');
        }
    });
});

describe('without a key', () => {
    it('asks nothing and throws nothing', async () => {
        const http = fixtureHttp(search);
        expect(await searchComicVine(http, '', 'saga')).toEqual([]);
        expect(await comicVineDetails(http, '', 46568)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});

describe('pingComicVine', () => {
    it('answers ok, invalid or failed', async () => {
        expect(await pingComicVine(fixtureHttp(search), 'k')).toBe('ok');
        expect(await pingComicVine(fixtureHttp(invalidKey), 'SECRET')).toBe('invalid');
        expect(await pingComicVine(fixtureHttp({}, 401), 'k')).toBe('invalid');
        expect(await pingComicVine(fixtureHttp({}, 420), 'k')).toBe('failed');
        expect(await pingComicVine(fixtureHttp({}, 500), 'k')).toBe('failed');
    });

    it('answers invalid for an empty key without asking', async () => {
        const http = fixtureHttp(search);
        expect(await pingComicVine(http, '  ')).toBe('invalid');
        expect(http.calls).toHaveLength(0);
    });
});
