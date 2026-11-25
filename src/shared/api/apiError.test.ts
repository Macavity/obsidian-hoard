import { describe, expect, it } from 'vitest';
import { ApiError, apiErrorMessage, apiErrorShort, apiLabel, httpError, lookupOfError } from './apiError';

describe('httpError', () => {
    it.each([
        ['tmdb', 401, '', false, 'auth'],
        ['omdb', 401, '{"Error":"Request limit reached!"}', false, 'rate-limited'],
        ['omdb', 401, '{"Error":"Invalid API key!"}', false, 'auth'],
        ['anilist', 403, '', false, 'server'],
        ['tenrai', 403, '', false, 'server'],
        ['tenrai', 403, '', true, 'auth'],
        ['tmdb', 429, '', false, 'rate-limited'],
        ['tmdb', 404, '', false, 'not-found'],
        ['cinemeta', 502, '', false, 'server'],
        ['tmdb', 418, '', false, 'http'],
    ] as const)('%s %i -> %s', (source, status, body, credentialSent, reason) => {
        const err = httpError(source, status, body, credentialSent);
        expect(err.reason).toBe(reason);
        expect(err.status).toBe(status);
    });

    it('keeps the service message from a GraphQL or flat body', () => {
        expect(httpError('anilist', 500, '{"errors":[{"message":"boom"}]}').providerMessage).toBe('boom');
        expect(httpError('tenrai', 500, '{"message":"upstream down"}').providerMessage).toBe('upstream down');
        expect(httpError('tenrai', 500, 'not json').providerMessage).toBe('');
    });
});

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
    });
});

describe('lookupOfError', () => {
    it('maps reasons to lookup outcomes', () => {
        expect(lookupOfError(new ApiError('tmdb', 'no-key', 'x'))).toEqual({ status: 'nokey' });
        expect(lookupOfError(httpError('tmdb', 401, ''))).toEqual({ status: 'nokey' });
        expect(lookupOfError(httpError('tmdb', 404, ''))).toEqual({ status: 'notfound' });
        expect(lookupOfError(httpError('tmdb', 500, ''))).toEqual({ status: 'failed' });
        expect(lookupOfError(new Error('x'))).toEqual({ status: 'failed' });
    });
});
