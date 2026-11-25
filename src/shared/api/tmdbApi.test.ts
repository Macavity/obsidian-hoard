import { describe, expect, it } from 'vitest';
import { searchTmdb, testTmdbKey, tmdbCollection, tmdbCollectionOf, tmdbDetails, tmdbFindByImdb } from './tmdbApi';
import { fakeHttp } from './fixtures/fakeHttp';
import searchMovie from './fixtures/tmdb-search-movie.json';
import searchTv from './fixtures/tmdb-search-tv.json';
import movie from './fixtures/tmdb-movie.json';
import tv from './fixtures/tmdb-tv.json';
import find from './fixtures/tmdb-find.json';
import collection from './fixtures/tmdb-collection.json';

const API = 'https://api.themoviedb.org/3';

describe('searchTmdb', () => {
    it('maps movie rows and sends the key only as a bearer header', async () => {
        const http = fakeHttp([['/search/movie?query=matrix&page=1', { body: searchMovie }]]);
        const hits = await searchTmdb(http, 'key1', 'movie', 'matrix');
        expect(hits).toEqual([
            { source: 'tmdb', kind: 'movie', imdbId: '', tmdbId: 603, malId: 0, title: 'The Matrix', releaseDate: '1999-03-31', posterUrl: 'https://image.tmdb.org/t/p/w342/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg' },
            { source: 'tmdb', kind: 'movie', imdbId: '', tmdbId: 604, malId: 0, title: 'The Matrix Reloaded', releaseDate: '2003-05-15', posterUrl: '' },
        ]);
        expect(http.calls[0]?.url.startsWith(`${API}/`)).toBe(true);
        expect(http.calls[0]?.url).not.toContain('key1');
        expect(http.calls[0]?.headers).toMatchObject({ Authorization: 'Bearer key1' });
    });

    it('maps tv rows as series', async () => {
        const hits = await searchTmdb(fakeHttp([['/search/tv?', { body: searchTv }]]), 'k', 'series', 'breaking bad');
        expect(hits[0]).toMatchObject({ kind: 'series', tmdbId: 1396, title: 'Breaking Bad', releaseDate: '2008-01-20' });
    });

    it('reads a second page up to 27 hits', async () => {
        const rows = (from: number) => Array.from({ length: 20 }, (_, i) => ({ id: from + i, title: `M${from + i}` }));
        const http = fakeHttp([
            ['page=1', { body: { results: rows(1), total_pages: 5 } }],
            ['page=2', { body: { results: rows(21), total_pages: 5 } }],
        ]);
        expect(await searchTmdb(http, 'k', 'movie', 'm')).toHaveLength(27);
        expect(http.calls).toHaveLength(2);
    });

    it('classifies a rejected key and a rate limit, and needs a key', async () => {
        await expect(searchTmdb(fakeHttp([['/search', { status: 401, text: '{"status_message":"Invalid API key"}' }]]), 'bad', 'movie', 'x'))
            .rejects.toMatchObject({ source: 'tmdb', reason: 'auth' });
        await expect(searchTmdb(fakeHttp([['/search', { status: 429, text: '' }]]), 'k', 'movie', 'x')).rejects.toMatchObject({ reason: 'rate-limited' });
        const http = fakeHttp([]);
        await expect(searchTmdb(http, ' ', 'movie', 'x')).rejects.toMatchObject({ reason: 'no-key' });
        expect(http.calls).toHaveLength(0);
    });
});

describe('tmdbDetails', () => {
    it('maps a movie with credits, studio and the official trailer', async () => {
        const http = fakeHttp([['/movie/603?append_to_response=videos,credits,external_ids', { body: movie }]]);
        expect(await tmdbDetails(http, 'k', 'movie', 603)).toEqual({
            source: 'tmdb', kind: 'movie', imdbId: 'tt0133093', tmdbId: 603, malId: 0, title: 'The Matrix', releaseDate: '1999-03-31',
            posterUrl: 'https://image.tmdb.org/t/p/w342/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg', url: 'https://www.imdb.com/title/tt0133093/',
            runtime: 136, seasons: [], director: ['Lilly Wachowski', 'Lana Wachowski'], cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss'],
            studio: ['Village Roadshow Pictures', 'Warner Bros. Pictures'], trailerUrl: 'https://www.youtube.com/watch?v=vKQi3bBA1y8', ratings: [],
        });
    });

    it('maps a series: seasons without specials, creators, networks first', async () => {
        const d = await tmdbDetails(fakeHttp([['/tv/1396?', { body: tv }]]), 'k', 'series', 1396);
        expect(d).toMatchObject({
            kind: 'series', imdbId: 'tt0903747', title: 'Breaking Bad', releaseDate: '2008-01-20', runtime: 47,
            seasons: [{ name: 'Season 1', episodes: 7, releaseDate: '2008-01-20' }, { name: 'Season 2', episodes: 13, releaseDate: '2009-03-08' }],
            director: ['Vince Gilligan'], studio: ['AMC'], cast: ['Bryan Cranston', 'Aaron Paul'], trailerUrl: '',
        });
    });

    it('falls back to a teaser, crew directors, companies and the tmdb page', async () => {
        const bare = { ...tv, networks: [], created_by: [], external_ids: {}, episode_run_time: [],
            credits: { cast: [], crew: [{ name: 'D', job: 'Director' }] },
            videos: { results: [{ site: 'YouTube', type: 'Teaser', key: 'teaserKey01' }] } };
        const d = await tmdbDetails(fakeHttp([['/tv/1396?', { body: bare }]]), 'k', 'series', 1396);
        expect(d).toMatchObject({ director: ['D'], studio: ['Sony Pictures Television Studios'], runtime: 0,
            url: 'https://www.themoviedb.org/tv/1396', imdbId: '', trailerUrl: 'https://www.youtube.com/watch?v=teaserKey01' });
    });

    it('is null for an unknown or invalid id', async () => {
        expect(await tmdbDetails(fakeHttp([]), 'k', 'movie', 9)).toBeNull();
        expect(await tmdbDetails(fakeHttp([]), 'k', 'movie', 0)).toBeNull();
    });
});

describe('tmdbFindByImdb', () => {
    it('finds the kind and id', async () => {
        const http = fakeHttp([['/find/tt0903747?external_source=imdb_id', { body: find }]]);
        expect(await tmdbFindByImdb(http, 'k', 'tt0903747')).toEqual({ kind: 'series', tmdbId: 1396 });
        const movieFind = { movie_results: [{ id: 603 }], tv_results: [] };
        expect(await tmdbFindByImdb(fakeHttp([['/find/', { body: movieFind }]]), 'k', 'tt0133093')).toEqual({ kind: 'movie', tmdbId: 603 });
        expect(await tmdbFindByImdb(fakeHttp([['/find/', { body: { movie_results: [], tv_results: [] } }]]), 'k', 'tt1')).toBeNull();
        expect(await tmdbFindByImdb(fakeHttp([]), 'k', 'nope')).toBeNull();
    });
});

describe('collections', () => {
    it('reads the collection of a movie', async () => {
        expect(await tmdbCollectionOf(fakeHttp([['/movie/603', { body: movie }]]), 'k', 603)).toBe(2344);
        expect(await tmdbCollectionOf(fakeHttp([['/movie/1', { body: { id: 1, belongs_to_collection: null } }]]), 'k', 1)).toBe(0);
        expect(await tmdbCollectionOf(fakeHttp([]), 'k', 2)).toBe(0);
    });

    it('maps a collection and its parts', async () => {
        expect(await tmdbCollection(fakeHttp([['/collection/2344', { body: collection }]]), 'k', 2344)).toEqual({
            id: 2344, name: 'The Matrix Collection', overview: 'The Matrix trilogy and its sequel.',
            posterUrl: 'https://image.tmdb.org/t/p/w342/bV9qTVHTVf0gkW0j7p7M0ILD4pG.jpg',
            parts: [
                { tmdbId: 604, title: 'The Matrix Reloaded', releaseDate: '2003-05-15', posterUrl: '' },
                { tmdbId: 603, title: 'The Matrix', releaseDate: '1999-03-31', posterUrl: 'https://image.tmdb.org/t/p/w342/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg' },
            ],
        });
        expect(await tmdbCollection(fakeHttp([]), 'k', 1)).toBeNull();
    });
});

describe('testTmdbKey', () => {
    it('passes with a working key and throws otherwise', async () => {
        await expect(testTmdbKey(fakeHttp([['/movie/550', { body: { id: 550 } }]]), 'k')).resolves.toBeUndefined();
        await expect(testTmdbKey(fakeHttp([['/movie/550', { status: 401, text: '' }]]), 'k')).rejects.toMatchObject({ reason: 'auth' });
        await expect(testTmdbKey(fakeHttp([['/movie/550', { body: {} }]]), 'k')).rejects.toMatchObject({ reason: 'parse' });
    });
});
