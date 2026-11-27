import { describe, expect, it } from 'vitest';
import { SecretStore } from './SecretStore';

describe('SecretStore', () => {
    it('reports a key the backend did not keep and trims values', () => {
        const kept = new Map<string, string>();
        const backend = {
            getSecret: (id: string) => (id.includes('omdb') ? null : (kept.get(id) ?? null)),
            setSecret: (id: string, v: string) => void kept.set(id, v),
        };
        const store = new SecretStore(backend);
        expect(store.write({ tmdbKey: '  abc  ', omdbKey: 'x' })).toEqual(['omdbKey']);
        expect(store.read().tmdbKey).toBe('abc');
    });

    it('reports a key whose write throws and keeps nothing elsewhere', () => {
        const kept = new Map<string, string>();
        const backend = {
            getSecret: (id: string) => kept.get(id) ?? null,
            setSecret: (id: string, v: string) => {
                if (id.includes('tenrai')) throw new Error('refused');
                kept.set(id, v);
            },
        };
        const store = new SecretStore(backend);
        expect(store.write({ tenraiKey: 'a' })).toEqual(['tenraiKey']);
        expect(store.read()).toEqual({});
        expect([...kept.keys()]).toEqual([]);
    });

    it('writes only changed values and reads only non-empty ones', () => {
        const kept = new Map<string, string>();
        let writes = 0;
        const backend = {
            getSecret: (id: string) => kept.get(id) ?? null,
            setSecret: (id: string, v: string) => { writes++; kept.set(id, v); },
        };
        const store = new SecretStore(backend);
        expect(store.write({ tmdbKey: 'a', omdbKey: undefined })).toEqual([]);
        expect(store.write({ tmdbKey: ' a ' })).toEqual([]);
        expect(writes).toBe(1);
        expect(store.read()).toEqual({ tmdbKey: 'a' });
    });

    it('keeps the Comic Vine key under its own id', () => {
        const kept = new Map<string, string>();
        const store = new SecretStore({ getSecret: (id) => kept.get(id) ?? null, setSecret: (id, v) => void kept.set(id, v) });
        expect(store.write({ comicVineKey: 'cv' })).toEqual([]);
        expect([...kept.keys()]).toEqual(['hoard-comicvine-key']);
        expect(store.read()).toEqual({ comicVineKey: 'cv' });
    });
});
