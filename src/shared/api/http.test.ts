import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiError';
import { API_TIMEOUT_MS, createThrottle, getJson, missingAsNull, postJson } from './http';
import { fakeHttp } from './fixtures/fakeHttp';

async function reasonOf(call: Promise<unknown>): Promise<string> {
    try {
        await call;
        return 'resolved';
    } catch (err) {
        return err instanceof ApiError ? err.reason : 'other';
    }
}

describe('getJson', () => {
    afterEach(() => { vi.useRealTimers(); });

    it('parses a 2xx body and passes the headers on', async () => {
        const http = fakeHttp([['/ok', { body: { a: 1 } }]]);
        expect(await getJson(http, 'tmdb', 'https://x/ok', { headers: { A: 'b' } })).toEqual({ a: 1 });
        expect(http.calls[0]).toEqual({ url: 'https://x/ok', method: 'GET', headers: { A: 'b' } });
    });

    it('classifies failures', async () => {
        const http = fakeHttp([
            ['/401', { status: 401, text: '' }],
            ['/429', { status: 429, text: '' }],
            ['/bad', { text: '<html>' }],
        ]);
        expect(await reasonOf(getJson(http, 'tmdb', 'https://x/401', { credentialSent: true }))).toBe('auth');
        expect(await reasonOf(getJson(http, 'cinemeta', 'https://x/401'))).toBe('server');
        expect(await reasonOf(getJson(http, 'tenrai', 'https://x/401', { credentialSent: true }))).toBe('auth');
        expect(await reasonOf(getJson(http, 'tmdb', 'https://x/429'))).toBe('rate-limited');
        expect(await reasonOf(getJson(http, 'tmdb', 'https://x/missing'))).toBe('not-found');
        expect(await reasonOf(getJson(http, 'tmdb', 'https://x/bad'))).toBe('parse');
    });

    it('turns a transport failure into a network error without leaking the address', async () => {
        const http = () => Promise.reject(new Error('failed https://x/?apikey=secret'));
        const err: unknown = await getJson(http, 'omdb', 'https://x/?apikey=secret').catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ApiError);
        expect(String(err)).not.toContain('secret');
        expect(err instanceof ApiError && err.reason).toBe('network');
    });

    it('gives up after the timeout', async () => {
        vi.useFakeTimers();
        const pending = reasonOf(getJson(() => new Promise(() => undefined), 'tmdb', 'https://x/slow'));
        await vi.advanceTimersByTimeAsync(API_TIMEOUT_MS);
        expect(await pending).toBe('network');
    });
});

describe('postJson', () => {
    it('sends a JSON body', async () => {
        const http = fakeHttp([['/gql', { body: { ok: true } }]]);
        expect(await postJson(http, 'anilist', 'https://x/gql', { q: 1 })).toEqual({ ok: true });
        expect(http.calls[0]).toMatchObject({ method: 'POST', body: '{"q":1}' });
        expect(http.calls[0]?.headers?.['Content-Type']).toBe('application/json');
    });
});

describe('missingAsNull', () => {
    it('turns not-found into null and rethrows the rest', async () => {
        expect(await missingAsNull(Promise.reject(new ApiError('tmdb', 'not-found', '')))).toBeNull();
        expect(await missingAsNull(Promise.resolve(3))).toBe(3);
        expect(await reasonOf(missingAsNull(Promise.reject(new ApiError('tmdb', 'auth', ''))))).toBe('auth');
    });
});

describe('createThrottle', () => {
    afterEach(() => { vi.useRealTimers(); });

    it('runs tasks one after another, gapMs apart, and survives a failing task', async () => {
        vi.useFakeTimers();
        const throttle = createThrottle(400);
        const starts: number[] = [];
        const task = (fail: boolean) => () => {
            starts.push(Date.now());
            return fail ? Promise.reject(new Error('x')) : Promise.resolve(starts.length);
        };
        const first = throttle(task(true)).catch(() => 'failed');
        const second = throttle(task(false));
        await vi.advanceTimersByTimeAsync(1000);
        expect(await first).toBe('failed');
        expect(await second).toBe(2);
        expect((starts[1] ?? 0) - (starts[0] ?? 0)).toBe(400);
    });
});
