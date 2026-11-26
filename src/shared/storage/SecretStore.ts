/** API keys live in Obsidian's secret storage under fixed Hoard-owned ids, never in a note or data.json. */

export type SecretKey = 'tmdbKey' | 'omdbKey' | 'tenraiKey' | 'comicVineKey';

/** Setting key -> secret id (lowercase alphanumeric with dashes, as Obsidian requires). */
const SECRET_IDS: Readonly<Record<SecretKey, string>> = {
    tmdbKey: 'hoard-tmdb-key',
    omdbKey: 'hoard-omdb-key',
    tenraiKey: 'hoard-tenrai-key',
    comicVineKey: 'hoard-comicvine-key',
};

const SECRET_KEYS: readonly SecretKey[] = ['tmdbKey', 'omdbKey', 'tenraiKey', 'comicVineKey'];

/** The slice of `app.secretStorage` Hoard uses. */
export interface SecretBackend {
    getSecret(id: string): string | null;
    setSecret(id: string, value: string): void;
}

export type SecretValues = Partial<Record<SecretKey, string>>;

export class SecretStore {
    constructor(private readonly backend: SecretBackend) {}

    private get(key: SecretKey): string {
        return this.backend.getSecret(SECRET_IDS[key]) ?? '';
    }

    /** Only keys that hold a non-empty value. */
    read(): SecretValues {
        const out: SecretValues = {};
        for (const key of SECRET_KEYS) {
            const v = this.get(key);
            if (v) out[key] = v;
        }
        return out;
    }

    /**
     * Writes only trimmed values that differ from storage; never logs values. Returns the keys
     * whose value is not in storage afterwards (a device without secure storage refuses writes).
     */
    write(values: SecretValues): SecretKey[] {
        const failed: SecretKey[] = [];
        for (const key of SECRET_KEYS) {
            const v = values[key]?.trim();
            if (v === undefined || v === this.get(key)) continue;
            try {
                this.backend.setSecret(SECRET_IDS[key], v);
            } catch {
                // reported below through the read-back
            }
            if (this.get(key) !== v) failed.push(key);
        }
        return failed;
    }
}
