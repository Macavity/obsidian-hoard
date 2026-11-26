import { describe, expect, it } from 'vitest';
import { creditNames, datePart, detailsOf, hitOf, imdbUrl, isImdbId, positiveId, startYear, youtubeUrl } from './fields';

describe('field helpers', () => {
    it('reads a youtube id from a bare id, a watch, embed or short link', () => {
        const want = 'https://www.youtube.com/watch?v=gY5nDXOtv_o';
        expect(youtubeUrl('gY5nDXOtv_o')).toBe(want);
        expect(youtubeUrl('https://www.youtube.com/watch?v=gY5nDXOtv_o')).toBe(want);
        expect(youtubeUrl('https://www.youtube-nocookie.com/embed/gY5nDXOtv_o?autoplay=1')).toBe(want);
        expect(youtubeUrl('https://youtu.be/gY5nDXOtv_o')).toBe(want);
        expect(youtubeUrl('not a video')).toBe('');
        expect(youtubeUrl('')).toBe('');
    });

    it('cuts dates and years', () => {
        expect(datePart('1999-03-31T00:00:00.000Z')).toBe('1999-03-31');
        expect(datePart('1999')).toBe('');
        expect(datePart(7)).toBe('');
        expect(startYear('2008–2013')).toBe('2008');
        expect(startYear('N/A')).toBe('');
    });

    it('cleans credit names and keeps ten', () => {
        const many = Array.from({ length: 12 }, (_, i) => `P${i}`);
        expect(creditNames([' A ', 'N/A', '', 'A', 'B'])).toEqual(['A', 'B']);
        expect(creditNames(many)).toHaveLength(10);
    });

    it('checks ids', () => {
        expect(isImdbId('tt0133093')).toBe(true);
        expect(isImdbId('tt01/../x')).toBe(false);
        expect(imdbUrl('tt1')).toBe('https://www.imdb.com/title/tt1/');
        expect(positiveId(5)).toBe(5);
        expect(positiveId(-1)).toBe(0);
        expect(positiveId(1.5)).toBe(0);
        expect(positiveId('5')).toBe(0);
    });

    it('fills empty fields', () => {
        const hit = hitOf('tmdb', 'movie', { title: 'X' });
        expect(hit).toEqual({ source: 'tmdb', kind: 'movie', imdbId: '', tmdbId: 0, malId: 0, title: 'X', releaseDate: '', posterUrl: '' });
        expect(detailsOf(hit, { runtime: 9 })).toMatchObject({ title: 'X', runtime: 9, url: '', seasons: [], ratings: [], trailerUrl: '' });
    });
});
