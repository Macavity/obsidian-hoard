import { describe, expect, it } from 'vitest';
import { ApiError, httpError } from '../api/apiError';
import { apiErrorMessage, apiErrorShort, apiLabel } from './apiErrorText';

describe('messages', () => {
    it('uses the service-specific sentence', () => {
        expect(apiErrorMessage(httpError('omdb', 401, '', false))).toMatch(/activation/);
        expect(apiErrorMessage(httpError('tmdb', 401, '', false))).toMatch(/v4/);
        expect(apiErrorMessage(httpError('tmdb', 429, '', false))).toMatch(/TMDB/);
    });

    it('shows the provider message for server errors with a sentence ending', () => {
        expect(apiErrorMessage(httpError('anilist', 500, '{"errors":[{"message":"boom"}]}'))).toBe('AniList: boom.');
    });

    it('reads the keyless outage sentence and the status chip', () => {
        expect(apiErrorMessage(httpError('cinemeta', 503, ''))).toBe('Cinemeta is unavailable right now (HTTP 503). Try again later.');
        expect(apiErrorShort(httpError('tmdb', 418, ''))).toBe('Failed (HTTP 418)');
    });

    it('handles errors that are no ApiError', () => {
        expect(apiErrorMessage(new Error('x'))).toBe('The request failed. Check your connection.');
        expect(apiErrorShort(new Error('x'))).toBe('Failed');
    });

    it('names the unknown service through i18n', () => {
        expect(apiErrorMessage(new ApiError('unknown', 'network', 'x'))).toBe('The service cannot be reached. Check your connection.');
        expect(apiLabel('tenrai')).toBe('Tenrai');
        expect(apiLabel('comicvine')).toBe('Comic Vine');
        expect(apiLabel('wikidata')).toBe('Wikidata');
    });
});
