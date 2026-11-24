import { describe, expect, it } from 'vitest';
import { omit } from './omit';

describe('omit', () => {
    it('returns a copy without the key and leaves the source alone', () => {
        const src = { a: 1, b: 2 };
        const out = omit(src, 'a');
        expect(out).toEqual({ b: 2 });
        expect('a' in out).toBe(false);
        expect(src).toEqual({ a: 1, b: 2 });
    });

    it('keeps enumerable symbol properties, like a spread', () => {
        const mark = Symbol('mark');
        const src = { a: 1, b: 2 };
        Object.defineProperty(src, mark, { value: 'kept', enumerable: true });
        expect(Object.getOwnPropertyDescriptor(omit(src, 'a'), mark)?.value).toBe('kept');
    });
});
