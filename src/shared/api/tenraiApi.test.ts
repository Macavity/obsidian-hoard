import { describe, expect, it } from 'vitest';
import { resolveTenraiEndpoint, searchTenrai, searchTenraiManga, TENRAI_BASE, tenraiDetails, tenraiMangaDetails, testTenrai } from './tenraiApi';
import { fakeHttp } from './fixtures/fakeHttp';
import search from './fixtures/tenrai-search.json';
import anime from './fixtures/tenrai-anime.json';
import animeFull from './fixtures/tenrai-anime-full.json';
import mangaSearch from './fixtures/tenrai-manga-search.json';
import mangaDetails from './fixtures/tenrai-manga-details.json';
import mangaOngoing from './fixtures/tenrai-manga-ongoing.json';

const DEFAULT = resolveTenraiEndpoint('', '');

describe('resolveTenraiEndpoint', () => {
    it('never sends the key to the default endpoint', () => {
        expect(resolveTenraiEndpoint('', 'secret')).toEqual({ base: TENRAI_BASE, headers: {}, custom: false, valid: true });
        expect(resolveTenraiEndpoint('http://plain.example/v4', 'secret')).toMatchObject({ base: TENRAI_BASE, headers: {}, valid: false });
        expect(resolveTenraiEndpoint('https://my.example/v4', 'secret')).toEqual({ base: 'https://my.example/v4', headers: { Authorization: 'Bearer secret' }, custom: true, valid: true });
    });

    it('rejects a query, a hash, a login or garbage and keeps the default', () => {
        for (const raw of ['https://my.example/v4?x=1', 'https://my.example/v4#a', 'https://u:p@my.example/v4', 'not a url']) {
            expect(resolveTenraiEndpoint(raw, 'secret')).toEqual({ base: TENRAI_BASE, headers: {}, custom: false, valid: false });
        }
    });

    it('treats the default typed by hand as the default and sends no header without a key', () => {
        expect(resolveTenraiEndpoint(` ${TENRAI_BASE}/ `, 'secret')).toEqual(DEFAULT);
        expect(resolveTenraiEndpoint('https://API.tenrai.org/v2', 'secret').headers).toEqual({});
        expect(resolveTenraiEndpoint('https://my.example/v4/', '  ')).toEqual({ base: 'https://my.example/v4', headers: {}, custom: true, valid: true });
    });
});

describe('searchTenrai', () => {
    it('maps anime rows', async () => {
        const http = fakeHttp([['/anime?q=cowboy%20bebop', { body: search }]]);
        const hits = await searchTenrai(http, DEFAULT, 'cowboy bebop');
        expect(hits).toHaveLength(2);
        expect(hits[0]).toEqual({
            source: 'tenrai', kind: 'anime', imdbId: '', tmdbId: 0, malId: 1, title: 'Cowboy Bebop',
            releaseDate: '1998-04-03', posterUrl: 'https://cdn.myanimelist.net/images/anime/4/19644l.jpg',
        });
        expect(http.calls).toHaveLength(1);
        expect(http.calls[0]?.headers).toEqual({});
    });

    it('reads a second page and stops at 27', async () => {
        const row = (id: number) => ({ mal_id: id, title: `A${id}` });
        const http = fakeHttp([
            ['page=1', { body: { data: Array.from({ length: 25 }, (_, i) => row(i + 1)), pagination: { has_next_page: true } } }],
            ['page=2', { body: { data: Array.from({ length: 25 }, (_, i) => row(i + 26)), pagination: { has_next_page: true } } }],
        ]);
        const hits = await searchTenrai(http, DEFAULT, 'a');
        expect(hits).toHaveLength(27);
        expect(http.calls).toHaveLength(2);
    });

    it('stops after two pages when an endpoint always names a next page', async () => {
        const http = fakeHttp([['/anime?', { body: { data: [{ title: 'no id' }], pagination: { has_next_page: true } } }]]);
        expect(await searchTenrai(http, DEFAULT, 'a')).toEqual([]);
        expect(http.calls).toHaveLength(2);
    });

    it('sends the bearer key to a custom endpoint, where a 401 is a rejected key', async () => {
        const ep = resolveTenraiEndpoint('https://my.example/v4', 'secret');
        const http = fakeHttp([['my.example', { status: 401, text: '' }]]);
        await expect(searchTenrai(http, ep, 'x')).rejects.toMatchObject({ reason: 'auth' });
        expect(http.calls[0]?.headers).toEqual({ Authorization: 'Bearer secret' });
    });

    it('treats a 401 from the default as an outage', async () => {
        await expect(searchTenrai(fakeHttp([['/anime', { status: 401, text: '' }]]), DEFAULT, 'x')).rejects.toMatchObject({ reason: 'server' });
    });
});

describe('tenraiDetails', () => {
    it('maps score, studio, trailer and one season', async () => {
        const d = await tenraiDetails(fakeHttp([['/anime/1', { body: anime }]]), DEFAULT, 1);
        expect(d).toMatchObject({
            kind: 'anime', malId: 1, title: 'Cowboy Bebop', url: 'https://myanimelist.net/anime/1/Cowboy_Bebop',
            runtime: 24, studio: ['Sunrise'], director: [], cast: [],
            trailerUrl: 'https://www.youtube.com/watch?v=gY5nDXOtv_o',
            seasons: [{ name: 'Season 1', episodes: 26, releaseDate: '1998-04-03' }],
            ratings: [{ kind: 'mal', value: 8.75, votes: 1082170 }],
        });
    });

    it('reads the trailer from the embed link and the runtime in hours', async () => {
        const data = { ...anime.data, title_english: null, episodes: null, score: null, duration: '1 hr 55 min',
            trailer: { youtube_id: null, url: null, embed_url: 'https://www.youtube-nocookie.com/embed/abcdefg?x=1' } };
        const d = await tenraiDetails(fakeHttp([['/anime/1', { body: { data } }]]), DEFAULT, 1);
        expect(d).toMatchObject({ title: 'Cowboy Bebop', runtime: 115, seasons: [], ratings: [], trailerUrl: 'https://www.youtube.com/watch?v=abcdefg' });
    });

    it('asks the full record and reads type, relations and the MAL ID of its season', async () => {
        const http = fakeHttp([['/anime/48417/full', { body: animeFull }]]);
        const d = await tenraiDetails(http, DEFAULT, 48417);
        expect(http.calls[0]?.url).toBe(`${TENRAI_BASE}/anime/48417/full`);
        expect(d?.seasons).toEqual([{ number: 1, name: 'Season 1', episodes: 12, releaseDate: '2023-01-08', malId: 48417 }]);
        expect(d?.anime).toEqual({ mediaType: 'TV', prequels: [{ malId: 40496, mediaType: 'TV' }], sequels: [{ malId: 48418, mediaType: 'TV' }] });
    });

    it('reads relations tolerantly: manga, bad ids and a missing type', async () => {
        const relations = [
            { relation: 'Sequel', entry: [{ mal_id: 'x', type: 'anime' }, { mal_id: 5, type: 'manga', media_type: 'Manga' }, { mal_id: 7, type: 'anime' }] },
            { relation: 'Adaptation', entry: [{ mal_id: 9, type: 'manga' }] },
            'junk',
        ];
        const d = await tenraiDetails(fakeHttp([['/anime/1', { body: { data: { ...anime.data, type: null, relations } } }]]), DEFAULT, 1);
        expect(d?.anime).toEqual({ mediaType: '', prequels: [], sequels: [{ malId: 7, mediaType: '' }] });
    });

    it('is null for an unknown or invalid id', async () => {
        expect(await tenraiDetails(fakeHttp([]), DEFAULT, 999)).toBeNull();
        const http = fakeHttp([]);
        expect(await tenraiDetails(http, DEFAULT, 0)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});

describe('testTenrai', () => {
    it('passes on a Jikan-shaped answer and fails otherwise', async () => {
        await expect(testTenrai(fakeHttp([['/anime/1', { body: anime }]]), DEFAULT)).resolves.toBeUndefined();
        await expect(testTenrai(fakeHttp([['/anime/1', { body: { id: 1 } }]]), DEFAULT)).rejects.toMatchObject({ reason: 'parse' });
    });
});

describe('searchTenraiManga', () => {
    it('maps manga hits and drops novels', async () => {
        const http = fakeHttp([['/manga?q=solo%20leveling', { body: mangaSearch }]]);
        const hits = await searchTenraiManga(http, DEFAULT, 'solo leveling');
        expect(hits).toHaveLength(2);
        expect(hits[0]).toEqual({
            source: 'tenrai', malId: 121496, comicVineId: 0, wikidataId: '', title: 'Solo Leveling',
            authors: ['Chugong', 'Jang, Sung-rak', 'Disciples'], year: '2018',
            coverUrl: 'https://cdn.myanimelist.net/images/manga/3/222295l.jpg', kind: 'Manhwa',
        });
        expect(hits.some((h) => h.malId === 119184)).toBe(false);
        expect(http.calls[0]?.headers).toEqual({});
    });

    it('maps the source kind from the type', async () => {
        const types = ['Manga', 'Manhwa', 'Manhua', 'One-shot', 'Doujin', 'Light Novel', 'Novel', 'OEL', null];
        const data = types.map((type, i) => ({ mal_id: i + 1, title: `T${i + 1}`, type }));
        const hits = await searchTenraiManga(fakeHttp([['/manga', { body: { data } }]]), DEFAULT, 'x');
        expect(hits.map((h) => h.kind)).toEqual(['Manga', 'Manhwa', 'Manhua', 'One-shot', 'Doujinshi', '', '']);
    });

    it('prefers the original title without an english one and skips rows without id', async () => {
        const data = [{ mal_id: 3, title: 'Orig', title_english: null, type: 'Manga' }, { title: 'no id' }];
        const hits = await searchTenraiManga(fakeHttp([['/manga', { body: { data } }]]), DEFAULT, 'x');
        expect(hits).toMatchObject([{ malId: 3, title: 'Orig', year: '', coverUrl: '', authors: [] }]);
    });
});

describe('tenraiMangaDetails', () => {
    it('maps totals, url, date and publisher', async () => {
        const d = await tenraiMangaDetails(fakeHttp([['/manga/121496', { body: mangaDetails }]]), DEFAULT, 121496);
        expect(d).toMatchObject({
            malId: 121496, kind: 'Manhwa', title: 'Solo Leveling', url: 'https://myanimelist.net/manga/121496/Solo_Leveling',
            releaseDate: '2018-03-04', totalChapters: 201, totalVolumes: 15, publisher: 'KakaoPage',
        });
    });

    it('reads totals as 0 for an ongoing title', async () => {
        expect(await tenraiMangaDetails(fakeHttp([['/manga/2', { body: mangaOngoing }]]), DEFAULT, 2))
            .toMatchObject({ totalChapters: 0, totalVolumes: 0, publisher: 'Young Animal' });
    });

    it('has an empty publisher without serializations', async () => {
        const data = { ...mangaOngoing.data, serializations: [] };
        expect(await tenraiMangaDetails(fakeHttp([['/manga/2', { body: { data } }]]), DEFAULT, 2)).toMatchObject({ publisher: '' });
    });

    it('answers null for an unknown or invalid id', async () => {
        expect(await tenraiMangaDetails(fakeHttp([['/manga', { status: 404, text: '{}' }]]), DEFAULT, 999999999)).toBeNull();
        const http = fakeHttp([]);
        expect(await tenraiMangaDetails(http, DEFAULT, 0)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});
