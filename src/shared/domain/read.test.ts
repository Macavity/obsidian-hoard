import { describe, expect, it } from 'vitest';
import { at, readList, readOptionalNumber, readRecord, readString, readStringList } from './read';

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
