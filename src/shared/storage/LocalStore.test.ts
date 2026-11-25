import { describe, expect, it, vi } from 'vitest';
import { LocalStore } from './LocalStore';
import { readList } from '../domain/read';

const plugin = (data?: unknown) => {
    const p = {
        data,
        loadData: vi.fn(() => Promise.resolve(p.data)),
        saveData: vi.fn((d: unknown) => { p.data = structuredClone(d); return Promise.resolve(); }),
    };
    return p;
};
const readString = (v: unknown): string => (typeof v === 'string' ? v : '');
const readOptionalNumber = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const numbers = (v: unknown): number[] => readList(v, readOptionalNumber);

describe('LocalStore', () => {
    it('sets, gets and persists a value', async () => {
        const p = plugin();
        const store = new LocalStore(p);
        await store.load();
        await store.set('collapsedSeasons:Series/Dark', [1, 3]);
        expect(store.get('collapsedSeasons:Series/Dark', numbers)).toEqual([1, 3]);
        expect(p.data).toEqual({ version: 1, ui: { 'collapsedSeasons:Series/Dark': [1, 3] } });

        const again = new LocalStore(p);
        await again.load();
        expect(again.get('collapsedSeasons:Series/Dark', numbers)).toEqual([1, 3]);
    });

    it('gives undefined for a missing key and reads stored values through the reader', async () => {
        const store = new LocalStore(plugin({ version: 1, ui: { a: 'text', b: [1, 'x', 2] } }));
        await store.load();
        expect(store.get('missing', numbers)).toBeUndefined();
        expect(store.get('a', readString)).toBe('text');
        expect(store.get('b', numbers)).toEqual([1, 2]);
    });

    it('renames a key and keeps its value', async () => {
        const p = plugin({ version: 1, ui: { 'k:Series/A': [2] } });
        const store = new LocalStore(p);
        await store.load();
        await store.renameKey('k:Series/A', 'k:Anime/A');
        expect(store.get('k:Series/A', numbers)).toBeUndefined();
        expect(store.get('k:Anime/A', numbers)).toEqual([2]);
        expect(p.data).toEqual({ version: 1, ui: { 'k:Anime/A': [2] } });
    });

    it('does nothing for a rename of a missing key or onto itself', async () => {
        const p = plugin({ version: 1, ui: { a: 1 } });
        const store = new LocalStore(p);
        await store.load();
        await store.renameKey('missing', 'b');
        await store.renameKey('a', 'a');
        expect(p.saveData).not.toHaveBeenCalled();
        expect(store.get('a', readOptionalNumber)).toBe(1);
    });

    it('deletes a key, and does not save for a missing one', async () => {
        const p = plugin({ version: 1, ui: { a: 1, b: 2 } });
        const store = new LocalStore(p);
        await store.load();
        await store.delete('a');
        expect(p.data).toEqual({ version: 1, ui: { b: 2 } });
        await store.delete('missing');
        expect(p.saveData).toHaveBeenCalledTimes(1);
    });

    it('starts empty and writable over missing, foreign or broken data', async () => {
        for (const data of [undefined, null, 'x', [], { schemaVersion: 2, settings: {} }, { version: 1, ui: [] }]) {
            const p = plugin(data);
            const store = new LocalStore(p);
            await store.load();
            expect(store.isWritable).toBe(true);
            expect(store.get('ui', numbers)).toBeUndefined();
            await store.set('a', 1);
            expect(p.data).toEqual({ version: 1, ui: { a: 1 } });
        }
    });

    it('never writes over data of a newer version, but keeps changes for the session', async () => {
        const newer = { version: 2, ui: { a: 1 }, more: true };
        const p = plugin(newer);
        const store = new LocalStore(p);
        await store.load();
        expect(store.isWritable).toBe(false);
        expect(store.get('a', readOptionalNumber)).toBeUndefined();
        await store.set('a', 5);
        await store.renameKey('a', 'b');
        await store.delete('b');
        await store.set('c', 1);
        expect(store.get('c', readOptionalNumber)).toBe(1);
        expect(p.saveData).not.toHaveBeenCalled();
        expect(p.data).toBe(newer);
    });

    it('does not hand out its own copy of a stored value', async () => {
        const store = new LocalStore(plugin());
        await store.load();
        const value = [1];
        await store.set('a', value);
        value.push(2);
        expect(store.get('a', numbers)).toEqual([1]);
    });
});
