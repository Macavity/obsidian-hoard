import { describe, expect, it } from 'vitest';
import { at, readWholeCount, readFinite, readList, readOptionalNumber, readRecord, readString, readStringList, readText, readTexts } from './read';

describe('read', () => {
    it('reads strings and numbers tolerantly', () => {
        expect(readString('a')).toBe('a');
        expect(readString(1)).toBe('');
        expect(readString(null, 'x')).toBe('x');
        expect(readOptionalNumber(3)).toBe(3);
        expect(readOptionalNumber(NaN)).toBeUndefined();
        expect(readOptionalNumber('3')).toBeUndefined();
    });

    it('reads lists and drops unreadable items', () => {
        expect(readStringList(['a', 1, 'b'])).toEqual(['a', 'b']);
        expect(readStringList('a')).toEqual([]);
        expect(readList([1, 2, 3], (v) => (typeof v === 'number' && v > 1 ? v * 2 : undefined))).toEqual([4, 6]);
    });

    it('reads records and walks paths', () => {
        expect(readRecord({ a: 1 })).toEqual({ a: 1 });
        expect(readRecord([1])).toEqual({});
        const data = { a: [{ b: 'x' }] };
        expect(at(data, 'a', 0, 'b')).toBe('x');
        expect(at(data, 'a', 1, 'b')).toBeUndefined();
        expect(at(data, 'a', 'b')).toBeUndefined();
        expect(at('s', 0)).toBeUndefined();
    });
});

describe('readText', () => {
    it('reads a text, a finite number as its text, anything else as empty', () => {
        expect(readText('a')).toBe('a');
        expect(readText(42)).toBe('42');
        expect(readText(Number.NaN)).toBe('');
        expect(readText(true)).toBe('');
    });
});

describe('readFinite and readWholeCount', () => {
    it('reads a finite number, else 0', () => {
        expect(readFinite(2.5)).toBe(2.5);
        expect(readFinite('3')).toBe(0);
        expect(readFinite(Number.POSITIVE_INFINITY)).toBe(0);
    });
    it('reads a whole number from 0, else 0', () => {
        expect(readWholeCount(7)).toBe(7);
        expect(readWholeCount(0)).toBe(0);
        expect(readWholeCount(-1)).toBe(0);
        expect(readWholeCount(1.5)).toBe(0);
        expect(readWholeCount('7')).toBe(0);
    });
});

describe('readTexts', () => {
    it('reads a single value as one element and drops blanks and non-texts', () => {
        expect(readTexts('Kindle')).toEqual(['Kindle']);
        expect(readTexts([' a ', '', 3, null, {}])).toEqual(['a', '3']);
        expect(readTexts(undefined)).toEqual([]);
    });
});
