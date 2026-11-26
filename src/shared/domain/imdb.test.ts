import { describe, expect, it } from 'vitest';
import { imdbIdFromLink } from './imdb';

describe('imdbIdFromLink', () => {
    it('extracts the tt id', () => {
        expect(imdbIdFromLink('https://www.imdb.com/title/tt0111161/')).toBe('tt0111161');
        expect(imdbIdFromLink('https://example.com')).toBe('');
        expect(imdbIdFromLink(undefined)).toBe('');
    });
});
