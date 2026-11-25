import { describe, expect, it } from 'vitest';
import { changedKeys } from './changedKeys';

describe('changedKeys', () => {
    it('lists keys added, removed or changed, in either object', () => {
        expect(changedKeys({ a: 1, b: 2, c: [1] }, { a: 1, b: 3, c: [1], d: 'x' })).toEqual(['b', 'd']);
        expect(changedKeys({ a: 1 }, {})).toEqual(['a']);
    });

    it('compares lists and records by value', () => {
        expect(changedKeys({ s: [{ n: 1 }] }, { s: [{ n: 1 }] })).toEqual([]);
        expect(changedKeys({ s: [{ n: 1 }] }, { s: [{ n: 2 }] })).toEqual(['s']);
    });
});
