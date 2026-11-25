import { describe, expect, it } from 'vitest';
import { FAILED, NOT_FOUND, NO_KEY, attempt, checkResultOf, firstFound, found } from './lookup';

describe('firstFound', () => {
    it('returns the first found result', async () => {
        const r = await firstFound([() => Promise.resolve(NOT_FOUND), () => Promise.resolve(found(1)), () => Promise.resolve(found(2))]);
        expect(r).toEqual(found(1));
    });

    it('treats a throwing source as failed and ranks failed over notfound over nokey', async () => {
        expect(await firstFound([() => Promise.reject(new Error('x')), () => Promise.resolve(NOT_FOUND)])).toEqual(FAILED);
        expect(await firstFound([() => Promise.resolve(NO_KEY), () => Promise.resolve(NOT_FOUND)])).toEqual(NOT_FOUND);
        expect(await firstFound([() => Promise.resolve(NO_KEY)])).toEqual(NO_KEY);
        expect(await firstFound([])).toEqual(NO_KEY);
    });
});

describe('attempt', () => {
    it('maps values, empties and throws', async () => {
        expect(await attempt(() => Promise.resolve('a'))).toEqual(found('a'));
        expect(await attempt(() => Promise.resolve(null))).toEqual(NOT_FOUND);
        expect(await attempt(() => Promise.resolve([]))).toEqual(NOT_FOUND);
        expect(await attempt(() => Promise.reject(new Error('x')))).toEqual(FAILED);
        expect(await attempt(() => Promise.reject(new Error('x')), () => NOT_FOUND)).toEqual(NOT_FOUND);
    });
});

describe('checkResultOf', () => {
    it('names what to record', () => {
        expect(checkResultOf(found(1))).toBeNull();
        expect(checkResultOf(NOT_FOUND)).toBe('notfound');
        expect(checkResultOf(FAILED)).toBe('transient');
        expect(checkResultOf(NO_KEY)).toBe('nokey');
    });
});
