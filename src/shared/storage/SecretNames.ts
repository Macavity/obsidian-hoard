import { isRecord } from '../util/isRecord';
import type { LocalStore } from './LocalStore';
import { DEFAULT_SECRET_NAMES, SECRET_KEYS, type SecretKey } from './SecretStore';

const STORE_KEY = 'secretNames';
const VALID_NAME = /^[a-z0-9-]+$/;

type Names = Partial<Record<SecretKey, string>>;

/** Only usable names that differ from the default survive; '' stands for a key the user unlinked. */
function readNames(raw: unknown): Names {
    const out: Names = {};
    if (!isRecord(raw)) return out;
    for (const key of SECRET_KEYS) {
        const v = raw[key];
        if (v === '' || (typeof v === 'string' && VALID_NAME.test(v) && v !== DEFAULT_SECRET_NAMES[key])) out[key] = v;
    }
    return out;
}

/**
 * Which secret each source key is read from, per device. Only what differs from the default is stored: another
 * name, or '' for a key the user unlinked. The secret itself never is.
 */
export class SecretNames {
    constructor(private readonly store: Pick<LocalStore, 'get' | 'set' | 'delete'>) {}

    private custom(): Names {
        return this.store.get(STORE_KEY, readNames) ?? {};
    }

    /** '' when the user unlinked the key. */
    name(key: SecretKey): string {
        return this.custom()[key] ?? DEFAULT_SECRET_NAMES[key];
    }

    isCustom(key: SecretKey): boolean {
        return this.custom()[key] !== undefined;
    }

    /** Null unlinks the key; the default name, like an unusable one, returns it to its default. */
    async set(key: SecretKey, name: string | null): Promise<void> {
        const next = readNames({ ...this.custom(), [key]: name ?? '' });
        if (Object.keys(next).length === 0) await this.store.delete(STORE_KEY);
        else await this.store.set(STORE_KEY, next);
    }
}
