import { describe, expect, it } from 'vitest';
import { cinemetaDetails, searchCinemeta } from './cinemetaApi';
import { fakeHttp } from './fixtures/fakeHttp';
import search from './fixtures/cinemeta-search.json';
import movie from './fixtures/cinemeta-movie.json';
import series from './fixtures/cinemeta-series.json';

describe('searchCinemeta', () => {
    it('maps catalog rows to hits', async () => {
        const http = fakeHttp([['/catalog/movie/top/search=the%20matrix.json', { body: search }]]);
        const hits = await searchCinemeta(http, 'movie', 'the matrix');
        expect(hits).toHaveLength(3);
        expect(hits[0]).toEqual({
            source: 'cinemeta', kind: 'movie', imdbId: 'tt0133093', tmdbId: 0, malId: 0, title: 'The Matrix',
            releaseDate: '1999', posterUrl: 'https://images.metahub.space/poster/small/tt0133093/img',
        });
        expect(http.calls[0]?.url).toBe('https://v3-cinemeta.strem.io/catalog/movie/top/search=the%20matrix.json');
    });

    it('drops rows without an imdb id and keeps at most 27', async () => {
        const metas = [{ id: 'kitsu:1', name: 'x' }, ...Array.from({ length: 30 }, (_, i) => ({ id: `tt${i + 1}`, name: `T${i}` }))];
        const hits = await searchCinemeta(fakeHttp([['search=', { body: { metas } }]]), 'series', 'x');
        expect(hits).toHaveLength(27);
        expect(hits[0]?.imdbId).toBe('tt1');
        expect(hits[0]?.kind).toBe('series');
    });

    it('treats a keyless 401 as an outage', async () => {
        const call = searchCinemeta(fakeHttp([['search=', { status: 401, text: '' }]]), 'movie', 'x');
        await expect(call).rejects.toMatchObject({ reason: 'server', source: 'cinemeta' });
    });
});

describe('cinemetaDetails', () => {
    it('maps a movie with imdb rating and trailer', async () => {
        const d = await cinemetaDetails(fakeHttp([['/meta/movie/tt0133093.json', { body: movie }]]), 'movie', 'tt0133093');
        expect(d).toMatchObject({
            source: 'cinemeta', kind: 'movie', imdbId: 'tt0133093', tmdbId: 603, title: 'The Matrix',
            releaseDate: '1999-03-31', url: 'https://www.imdb.com/title/tt0133093/', runtime: 136, seasons: [],
            director: ['Lana Wachowski', 'Lilly Wachowski'], cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss'],
            studio: [], trailerUrl: 'https://www.youtube.com/watch?v=FVI84Dfx2-I', ratings: [{ kind: 'imdb', value: 8.7, votes: 0 }],
        });
    });

    it('builds seasons from the videos, without specials', async () => {
        const d = await cinemetaDetails(fakeHttp([['/meta/series/', { body: series }]]), 'series', 'tt0903747');
        expect(d?.seasons).toEqual([
            { number: 1, name: 'Season 1', episodes: 3, releaseDate: '2008-01-21' },
            { number: 2, name: 'Season 2', episodes: 2, releaseDate: '2009-03-09' },
        ]);
        expect(d?.runtime).toBe(49);
        expect(d?.director).toEqual([]);
        expect(d?.ratings).toEqual([{ kind: 'imdb', value: 9.5, votes: 0 }]);
    });

    it('falls back to trailer streams and skips a missing rating', async () => {
        const meta = { ...movie.meta, trailers: [], imdbRating: '', runtime: '2h 5min' };
        const d = await cinemetaDetails(fakeHttp([['/meta/', { body: { meta } }]]), 'movie', 'tt0133093');
        expect(d?.trailerUrl).toBe('https://www.youtube.com/watch?v=FVI84Dfx2-I');
        expect(d?.ratings).toEqual([]);
        expect(d?.runtime).toBe(125);
    });

    it('is null for a foreign record, an unknown id or a malformed id', async () => {
        const foreign = { meta: { id: 'tt0903747', name: 'Other', releaseInfo: '2010' } };
        expect(await cinemetaDetails(fakeHttp([['/meta/', { body: foreign }]]), 'movie', 'tt0903747')).toBeNull();
        expect(await cinemetaDetails(fakeHttp([]), 'movie', 'tt1')).toBeNull();
        const http = fakeHttp([]);
        expect(await cinemetaDetails(http, 'movie', '../x')).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});
