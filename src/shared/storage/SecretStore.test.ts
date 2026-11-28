import { describe, expect, it } from 'vitest';
import { DEFAULT_SECRET_NAMES, SecretStore } from './SecretStore';

describe('SecretStore', () => {
    it('reads each key under its name, trimmed, and leaves out empty ones', () => {
        const kept = new Map([['my-tmdb', '  abc  '], ['hoard-omdb-key', '   ']]);
        const store = new SecretStore(
            { getSecret: (id) => kept.get(id) ?? null },
            (key) => (key === 'tmdbKey' ? 'my-tmdb' : DEFAULT_SECRET_NAMES[key]),
        );
        expect(store.read()).toEqual({ tmdbKey: 'abc' });
    });

    it('reads nothing for an unlinked key', () => {
        const asked: string[] = [];
        const store = new SecretStore({ getSecret: (id) => (asked.push(id), 'x') }, (key) => (key === 'tmdbKey' ? '' : DEFAULT_SECRET_NAMES[key]));
        expect(store.read().tmdbKey).toBeUndefined();
        expect(asked).not.toContain('');
    });

    it('has no way to write', () => {
        expect('write' in SecretStore.prototype).toBe(false);
    });
});
