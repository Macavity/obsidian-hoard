/** API keys live in Obsidian's secret storage, never in a note or data.json. Hoard reads them by name and writes none. */

export type SecretKey = 'tmdbKey' | 'omdbKey' | 'tenraiKey' | 'comicVineKey';

/** Setting key -> the secret name used while the user picked no other (lowercase alphanumeric with dashes). */
export const DEFAULT_SECRET_NAMES: Readonly<Record<SecretKey, string>> = {
    tmdbKey: 'hoard-tmdb-key',
    omdbKey: 'hoard-omdb-key',
    tenraiKey: 'hoard-tenrai-key',
    comicVineKey: 'hoard-comicvine-key',
};

export const SECRET_KEYS: readonly SecretKey[] = ['tmdbKey', 'omdbKey', 'tenraiKey', 'comicVineKey'];

/** The slice of `app.secretStorage` Hoard uses. */
export interface SecretBackend {
    getSecret(id: string): string | null;
}

export type SecretValues = Partial<Record<SecretKey, string>>;

export class SecretStore {
    constructor(
        private readonly backend: SecretBackend,
        private readonly names: (key: SecretKey) => string,
    ) {}

    /** Only keys that are linked to a name and whose secret exists on this device with a non-empty value; values are trimmed. */
    read(): SecretValues {
        const out: SecretValues = {};
        for (const key of SECRET_KEYS) {
            const name = this.names(key);
            const v = name ? this.backend.getSecret(name)?.trim() : undefined;
            if (v) out[key] = v;
        }
        return out;
    }
}
