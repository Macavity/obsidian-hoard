import { describe, expect, it } from 'vitest';
import { ApiError, httpError, lookupOfError } from './apiError';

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
        ['wikidata', 403, '', false, 'server'],
        ['comicvine', 401, '', false, 'auth'],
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

describe('lookupOfError', () => {
    it('maps reasons to lookup outcomes', () => {
        expect(lookupOfError(new ApiError('tmdb', 'no-key', 'x'))).toEqual({ status: 'nokey' });
        expect(lookupOfError(httpError('tmdb', 401, ''))).toEqual({ status: 'nokey' });
        expect(lookupOfError(httpError('tmdb', 404, ''))).toEqual({ status: 'notfound' });
        expect(lookupOfError(httpError('tmdb', 500, ''))).toEqual({ status: 'failed' });
        expect(lookupOfError(new Error('x'))).toEqual({ status: 'failed' });
    });
});
