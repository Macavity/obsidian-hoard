import { describe, expect, it } from 'vitest';
import { defined, optional } from './defined';

describe('optional', () => {
    it('gives the key only for a set value', () => {
        expect(optional('Rating', 3)).toEqual({ Rating: 3 });
        expect(optional('Rating', 0)).toEqual({});
        expect(optional('Review', '')).toEqual({});
        expect(optional('Review', undefined)).toEqual({});
    });
});

describe('defined', () => {
    it('drops undefined values and keeps every other falsy one', () => {
        const out = defined({ a: 1, b: undefined, c: 0, d: '', e: null });
        expect(out).toEqual({ a: 1, c: 0, d: '', e: null });
        expect('b' in out).toBe(false);
    });
});
