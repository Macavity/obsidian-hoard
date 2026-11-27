import { describe, expect, it } from 'vitest';
import { isRecord } from '../util/isRecord';
import { LocalStore } from './LocalStore';
import { SecretNames } from './SecretNames';

async function setup(ui: Record<string, unknown> = {}) {
    let file: unknown = { version: 1, ui };
    const local = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            file = structuredClone(d);
            return Promise.resolve();
        },
    });
    await local.load();
    const saved = (): Record<string, unknown> => (isRecord(file) && isRecord(file.ui) ? file.ui : {});
    return { names: new SecretNames(local), saved };
}

describe('SecretNames', () => {
    it('answers the default name while nothing is stored', async () => {
        const { names } = await setup();
        expect(names.name('tmdbKey')).toBe('hoard-tmdb-key');
        expect(names.isCustom('tmdbKey')).toBe(false);
    });

    it('stores only a name that differs from the default', async () => {
        const { names, saved } = await setup();
        await names.set('tmdbKey', 'my-tmdb');
        expect(names.name('tmdbKey')).toBe('my-tmdb');
        expect(names.isCustom('tmdbKey')).toBe(true);
        expect(names.name('omdbKey')).toBe('hoard-omdb-key');
        expect(saved().secretNames).toEqual({ tmdbKey: 'my-tmdb' });
    });

    it.each([null, ''])('keeps a key unlinked on %j', async (value) => {
        const { names, saved } = await setup({ secretNames: { tmdbKey: 'my-tmdb' } });
        await names.set('tmdbKey', value);
        expect(names.name('tmdbKey')).toBe('');
        expect(names.isCustom('tmdbKey')).toBe(true);
        expect(saved().secretNames).toEqual({ tmdbKey: '' });
    });

    it('drops the entry and the empty key on the default name', async () => {
        const { names, saved } = await setup({ secretNames: { tmdbKey: '' } });
        await names.set('tmdbKey', 'hoard-tmdb-key');
        expect(names.name('tmdbKey')).toBe('hoard-tmdb-key');
        expect(Object.hasOwn(saved(), 'secretNames')).toBe(false);
    });

    it('keeps the other names when one returns to its default', async () => {
        const { names, saved } = await setup({ secretNames: { tmdbKey: 'my-tmdb', omdbKey: 'my-omdb' } });
        await names.set('tmdbKey', 'hoard-tmdb-key');
        expect(saved().secretNames).toEqual({ omdbKey: 'my-omdb' });
    });

    it('keeps whatever name the picker hands over, since only Obsidian knows which ids it allows', async () => {
        const { names } = await setup();
        await names.set('tmdbKey', 'My_Key');
        expect(names.name('tmdbKey')).toBe('My_Key');
    });

    it.each([42, null, { a: 1 }])('falls back to the default on the stored value %j', async (stored) => {
        const { names } = await setup({ secretNames: { omdbKey: stored } });
        expect(names.name('omdbKey')).toBe('hoard-omdb-key');
        expect(names.isCustom('omdbKey')).toBe(false);
    });
});
