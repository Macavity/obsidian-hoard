import { describe, expect, it } from 'vitest';
import { getBaseline, getNotesBaseline, sameStoredState, setBaseline, setNotesBaseline } from './baseline';

describe('baseline', () => {
    it('remembers the stored state a copy was made from', () => {
        const base = { id: 'Movie/A', rating: 1 };
        const view = { id: 'Movie/A', rating: 3 };
        expect(getBaseline(view)).toBeUndefined();
        setBaseline(view, base);
        expect(getBaseline(view)).toBe(base);
    });

    it('survives a spread but never reaches keys, JSON or a structured clone', () => {
        const view = { id: 'Movie/A' };
        setBaseline(view, { id: 'Movie/A' });
        expect(getBaseline({ ...view })).toEqual({ id: 'Movie/A' });
        expect(Object.keys(view)).toEqual(['id']);
        expect(JSON.stringify(view)).toBe('{"id":"Movie/A"}');
        expect(getBaseline(structuredClone(view))).toBeUndefined();
    });

    it('keeps the note body baseline apart from the stored state', () => {
        const view = { id: 'Movie/A' };
        expect(getNotesBaseline(view)).toBeUndefined();
        setNotesBaseline(view, 'old text');
        setNotesBaseline(view, 'new text');
        expect(getNotesBaseline(view)).toBe('new text');
        expect(getBaseline(view)).toBeUndefined();
    });
});

describe('sameStoredState', () => {
    it('ignores the id and compares the rest by value', () => {
        const a = { id: 'Movie/A', rating: 1 };
        expect(sameStoredState(a, a)).toBe(true);
        expect(sameStoredState(a, { id: 'Movie/B', rating: 1 })).toBe(true);
        expect(sameStoredState(a, { id: 'Movie/A', rating: 2 })).toBe(false);
    });
});
