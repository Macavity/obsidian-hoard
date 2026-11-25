import { describe, expect, it } from 'vitest';
import { defined } from './defined';

describe('defined', () => {
    it('drops undefined values and keeps every other falsy one', () => {
        const out = defined({ a: 1, b: undefined, c: 0, d: '', e: null });
        expect(out).toEqual({ a: 1, c: 0, d: '', e: null });
        expect('b' in out).toBe(false);
    });
});
