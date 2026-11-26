import { describe, expect, it } from 'vitest';
import { omdbDetails, searchOmdb, testOmdbKey } from './omdbApi';
import { fakeHttp } from './fixtures/fakeHttp';
import search from './fixtures/omdb-search.json';
import movie from './fixtures/omdb-movie.json';
import series from './fixtures/omdb-series.json';
import season from './fixtures/omdb-season.json';
import notFound from './fixtures/omdb-not-found.json';

const fixtureHttp = (body: unknown) => fakeHttp([['omdbapi.com', { body }]]);

describe('searchOmdb', () => {
    it('maps rows and sends the key only to omdb', async () => {
        const http = fixtureHttp(search);
        const hits = await searchOmdb(http, 'k&y', 'series', 'breaking bad');
        expect(hits).toEqual([
            { source: 'omdb', kind: 'series', imdbId: 'tt0903747', tmdbId: 0, malId: 0, title: 'Breaking Bad', releaseDate: '2008', posterUrl: 'https://m.media-amazon.com/images/M/bb.jpg' },
            { source: 'omdb', kind: 'series', imdbId: 'tt1495708', tmdbId: 0, malId: 0, title: 'Breaking Bad: Original Minisodes', releaseDate: '2009', posterUrl: '' },
        ]);
        expect(http.calls).toHaveLength(1);
        expect(http.calls[0]?.url).toBe('https://www.omdbapi.com/?s=breaking%20bad&type=series&page=1&apikey=k%26y');
    });

    it('pages up to 27 hits and stops behind the last page', async () => {
        const rows = (from: number) => Array.from({ length: 10 }, (_, i) => ({ imdbID: `tt${from + i}`, Title: `T${from + i}` }));
        const full = fakeHttp([
            ['page=1', { body: { Search: rows(1), Response: 'True' } }],
            ['page=2', { body: { Search: rows(11), Response: 'True' } }],
            ['page=3', { body: { Search: rows(21), Response: 'True' } }],
        ]);
        expect(await searchOmdb(full, 'k', 'movie', 'x')).toHaveLength(27);
        const short = fakeHttp([['page=1', { body: { Search: rows(1), Response: 'True' } }], ['page=2', { body: notFound }]]);
        expect(await searchOmdb(short, 'k', 'movie', 'x')).toHaveLength(10);
        expect(await searchOmdb(fixtureHttp({ Response: 'False', Error: 'Movie not found!' }), 'k', 'movie', 'x')).toEqual([]);
    });

    it('classifies key and limit problems in 200 and 401 answers', async () => {
        await expect(searchOmdb(fixtureHttp({ Response: 'False', Error: 'Invalid API key!' }), 'k', 'movie', 'x')).rejects.toMatchObject({ reason: 'auth' });
        await expect(searchOmdb(fixtureHttp({ Response: 'False', Error: 'Request limit reached!' }), 'k', 'movie', 'x')).rejects.toMatchObject({ reason: 'rate-limited' });
        await expect(searchOmdb(fakeHttp([['omdb', { status: 401, text: '{"Error":"Invalid API key!"}' }]]), 'k', 'movie', 'x')).rejects.toMatchObject({ reason: 'auth' });
        await expect(searchOmdb(fakeHttp([['omdb', { status: 429, text: '' }]]), 'k', 'movie', 'x')).rejects.toMatchObject({ reason: 'rate-limited' });
        await expect(searchOmdb(fakeHttp([]), '', 'movie', 'x')).rejects.toMatchObject({ reason: 'no-key' });
    });

    it('keeps the key out of the error', async () => {
        const err: unknown = await searchOmdb(fakeHttp([['omdb', { status: 401, text: '' }]]), 'secret-key', 'movie', 'x').catch((e: unknown) => e);
        expect(JSON.stringify(err)).not.toContain('secret-key');
        expect(String(err)).not.toContain('secret-key');
    });
});

describe('omdbDetails', () => {
    it('reads imdb and rotten tomatoes ratings', async () => {
        const d = await omdbDetails(fixtureHttp(movie), 'k', 'tt0133093');
        expect(d?.ratings).toEqual([{ kind: 'imdb', value: 8.7, votes: 2100000 }, { kind: 'rt', value: 83, votes: 0 }]);
    });

    it('maps a movie', async () => {
        expect(await omdbDetails(fixtureHttp(movie), 'k', 'tt0133093')).toMatchObject({
            source: 'omdb', kind: 'movie', imdbId: 'tt0133093', title: 'The Matrix', releaseDate: '1999-03-31',
            posterUrl: 'https://m.media-amazon.com/images/M/matrix.jpg', url: 'https://www.imdb.com/title/tt0133093/',
            runtime: 136, seasons: [], director: ['Lana Wachowski', 'Lilly Wachowski'],
            cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss'], studio: [], trailerUrl: '',
        });
    });

    it('maps a series with writers as directors and one request per season', async () => {
        const http = fakeHttp([
            ['Season=1', { body: season }],
            ['Season=2', { body: { ...season, Episodes: [{ Released: 'N/A' }] } }],
            ['Season=3', { body: notFound }],
            ['i=tt0903747', { body: series }],
        ]);
        const d = await omdbDetails(http, 'k', 'tt0903747');
        expect(d).toMatchObject({
            kind: 'series', releaseDate: '2008', runtime: 49, director: ['Vince Gilligan'],
            ratings: [{ kind: 'imdb', value: 9.5, votes: 0 }],
            seasons: [{ number: 1, name: 'Season 1', episodes: 2, releaseDate: '2008-01-20' }, { number: 2, name: 'Season 2', episodes: 1, releaseDate: '' }],
        });
        expect(http.calls).toHaveLength(4);
    });

    it('reads no seasons when another source has them, and fails when a season request fails', async () => {
        const skipped = fakeHttp([['i=tt0903747', { body: series }]]);
        expect((await omdbDetails(skipped, 'k', 'tt0903747', () => Promise.resolve(false)))?.seasons).toEqual([]);
        expect(skipped.calls).toHaveLength(1);
        const broken = fakeHttp([['Season=1', { body: season }], ['Season=2', { status: 500, text: '' }], ['i=tt0903747', { body: series }]]);
        await expect(omdbDetails(broken, 'k', 'tt0903747')).rejects.toMatchObject({ source: 'omdb' });
    });

    it('is null when omdb does not know the id', async () => {
        expect(await omdbDetails(fixtureHttp(notFound), 'k', 'tt0000000')).toBeNull();
        const http = fakeHttp([]);
        expect(await omdbDetails(http, 'k', 'x')).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});

describe('testOmdbKey', () => {
    it('passes with a working key and throws otherwise', async () => {
        await expect(testOmdbKey(fixtureHttp(movie), 'k')).resolves.toBeUndefined();
        await expect(testOmdbKey(fixtureHttp({ Response: 'False', Error: 'Invalid API key!' }), 'k')).rejects.toMatchObject({ reason: 'auth' });
        await expect(testOmdbKey(fixtureHttp(notFound), 'k')).rejects.toMatchObject({ reason: 'http', providerMessage: 'Incorrect IMDb ID.' });
    });
});
