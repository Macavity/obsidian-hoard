import { describe, expect, it } from 'vitest';
import { anilistMangaToMal, malIdOfAniList } from './anilistLink';
import { fakeHttp } from './fixtures/fakeHttp';
import media from './fixtures/anilist-media.json';

describe('malIdOfAniList', () => {
    it('reads the MyAnimeList id of an AniList entry', async () => {
        const http = fakeHttp([['graphql.anilist.co', { body: media }]]);
        expect(await malIdOfAniList(http, 1)).toBe(1);
        expect(http.calls[0]).toMatchObject({ url: 'https://graphql.anilist.co', method: 'POST' });
        expect(JSON.parse(http.calls[0]?.body ?? '{}')).toMatchObject({ variables: { id: 1 } });
    });

    it('is 0 without a link, for an unknown or invalid id', async () => {
        expect(await malIdOfAniList(fakeHttp([['anilist', { body: { data: { Media: { idMal: null } } } }]]), 5)).toBe(0);
        const unknown = { errors: [{ message: 'Not Found.', status: 404 }], data: { Media: null } };
        expect(await malIdOfAniList(fakeHttp([['anilist', { status: 404, text: JSON.stringify(unknown) }]]), 9)).toBe(0);
        const http = fakeHttp([]);
        expect(await malIdOfAniList(http, 0)).toBe(0);
        expect(http.calls).toHaveLength(0);
    });

    it('classifies failures, including GraphQL errors in a 200', async () => {
        await expect(malIdOfAniList(fakeHttp([['anilist', { status: 403, text: '' }]]), 1)).rejects.toMatchObject({ reason: 'server' });
        const limited = { errors: [{ message: 'Too Many Requests.' }], data: null };
        await expect(malIdOfAniList(fakeHttp([['anilist', { body: limited }]]), 1)).rejects.toMatchObject({ reason: 'rate-limited' });
        const broken = { errors: [{ message: 'Syntax Error' }], data: null };
        await expect(malIdOfAniList(fakeHttp([['anilist', { body: broken }]]), 1)).rejects.toMatchObject({ reason: 'http', providerMessage: 'Syntax Error' });
    });
});

describe('anilistMangaToMal', () => {
    it('reads the MyAnimeList id of an AniList manga', async () => {
        const http = fakeHttp([['graphql.anilist.co', { body: { data: { Media: { idMal: 121496 } } } }]]);
        expect(await anilistMangaToMal(http, 105398)).toBe(121496);
        expect(http.calls[0]?.body).toContain('type: MANGA');
        expect(JSON.parse(http.calls[0]?.body ?? '{}')).toMatchObject({ variables: { id: 105398 } });
    });

    it('is null without a link, for an unknown or invalid id', async () => {
        expect(await anilistMangaToMal(fakeHttp([['anilist', { body: { data: { Media: { idMal: null } } } }]]), 5)).toBeNull();
        const unknown = { errors: [{ message: 'Not Found.', status: 404 }], data: { Media: null } };
        expect(await anilistMangaToMal(fakeHttp([['anilist', { status: 404, text: JSON.stringify(unknown) }]]), 9)).toBeNull();
        const http = fakeHttp([]);
        expect(await anilistMangaToMal(http, 0)).toBeNull();
        expect(http.calls).toHaveLength(0);
    });
});
