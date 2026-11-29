import { describe, expect, it } from 'vitest';
import { changedKeys, withChanged } from './changedKeys';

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

describe('withChanged', () => {
    it("takes only the listed keys that changed since opened from the draft, the rest from base", () => {
        const base = { a: 1, b: ["x"], c: "base" };
        const opened = { a: 1, b: ["x"], c: "open" };
        const draft = { a: 2, b: ["x"], c: "draft" };
        expect(withChanged(base, opened, draft, ["a", "b"])).toEqual({ a: 2, b: ["x"], c: "base" });
        expect(withChanged(base, opened, { ...opened, b: ["y"] }, ["a", "b", "c"])).toEqual({ a: 1, b: ["y"], c: "base" });
    });
});
