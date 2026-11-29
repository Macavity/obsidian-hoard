import type { ApiCheckResult } from "../api/lookup";
import { readOptionalNumber, readRecord } from "../domain/read";
import type { LocalStore } from "../storage/LocalStore";
import { isRecord } from "../util/isRecord";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

/** How long a check result holds before the field is due again. ok and nokey hold until something else changes. */
const RETRY_AFTER: Record<ApiCheckResult, number> = {
    ok: Number.POSITIVE_INFINITY,
    transient: HOUR,
    notfound: 7 * DAY,
    nokey: Number.POSITIVE_INFINITY,
};

const RESULTS: readonly ApiCheckResult[] = ["ok", "notfound", "transient", "nokey"];

interface Check { at: number; result: ApiCheckResult }
type Checks<F extends string> = Partial<Record<F, Check>>;
interface CacheEntry<D, F extends string> { data: D; checks: Checks<F> }

/** A field whose found value goes stale: due again `maxAge` ms after `fetchedAt` (epoch ms, 0 = never). */
export interface ExpiringField<D> {
    fetchedAt(d: D): number;
    maxAge: number;
}

/** What one owner keeps in the cache: where, its data shape and its fields. */
export interface SourceCacheSpec<D, F extends string> {
    /** Key of the cache in the device store. */
    storeKey: string;
    /** Every field with a retry state of its own. */
    fields: readonly F[];
    empty(): D;
    /** Reads stored data tolerantly; anything broken reads as empty. */
    read(v: unknown): D;
    /** Whether the cache already holds the field's value, which is then final; a field without one counts its check only. */
    has: Partial<Record<F, (d: D) => boolean>>;
    /** Fields whose value is fetched again after an age, instead of being final. */
    expiring?: Partial<Record<F, ExpiringField<D>>>;
    /** Ms a found (`ok`) check holds per field; a field with one is due by its check alone, whatever `has` says. Without one, `ok` is final. */
    okHolds?: Partial<Record<F, number>>;
}

const checkDue = (check: Check, now: number, okHolds: number): boolean =>
    now >= check.at + (check.result === "ok" ? okHolds : RETRY_AFTER[check.result]);

/**
 * Device-local cache of what the sources said, keyed by source id, with a retry state per field. A found value is
 * final, except on an expiring field, which is due again its max age after it was fetched, and on a field with an
 * `okHolds` entry, which is due again that long after its found check, held value or not. A network failure is
 * retried after an hour, a miss after seven days, a missing key only after `resetNoKey`.
 */
export class DeviceSourceCache<D, F extends string> {
    private entries: Map<string, CacheEntry<D, F>> | undefined;
    private readonly listeners = new Set<(key: string) => void>();
    /** Open `batch` calls; while any is open, changes wait for the one save at the end. */
    private batches = 0;
    private readonly unsaved = new Set<string>();

    constructor(
        private readonly store: Pick<LocalStore, "get" | "set">,
        private readonly now: () => number,
        private readonly spec: SourceCacheSpec<D, F>,
    ) {}

    get(key: string): D | undefined {
        const data = this.all().get(key)?.data;
        return data && structuredClone(data);
    }

    async patch(key: string, part: Partial<D>): Promise<void> {
        const entry = this.entryOf(key);
        entry.data = { ...entry.data, ...structuredClone(part) };
        await this.save([key]);
    }

    async recordCheck(key: string, field: F, result: ApiCheckResult): Promise<void> {
        this.entryOf(key).checks[field] = { at: this.now(), result };
        await this.save([key]);
    }

    /** What the last check of a field found; undefined when it was never checked. */
    lastResult(key: string, field: F): ApiCheckResult | undefined {
        return this.all().get(key)?.checks[field]?.result;
    }

    due(key: string, field: F): boolean {
        const entry = this.all().get(key);
        if (!entry) return true;
        const expiring = this.spec.expiring?.[field];
        if (expiring) return this.expiredDue(entry, field, expiring);
        const hold = this.spec.okHolds?.[field];
        if (hold === undefined && this.spec.has[field]?.(entry.data)) return false;
        const check = entry.checks[field];
        return !check || checkDue(check, this.now(), hold ?? RETRY_AFTER.ok);
    }

    /** When a field was last checked (epoch ms); undefined when never. */
    checkedAt(key: string, field: F): number | undefined {
        return this.all().get(key)?.checks[field]?.at;
    }

    /** A key was set or changed: every field that waited for one is due again. */
    async resetNoKey(): Promise<void> {
        const changed: string[] = [];
        for (const [key, entry] of this.all()) {
            const waiting = this.spec.fields.filter((field) => entry.checks[field]?.result === "nokey");
            for (const field of waiting) delete entry.checks[field];
            if (waiting.length > 0) changed.push(key);
        }
        await this.save(changed);
    }

    /** Drops every key not in `keep`, i.e. the cached data of titles no longer in the vault. */
    async prune(keep: ReadonlySet<string>): Promise<void> {
        const gone = [...this.all().keys()].filter((key) => !keep.has(key));
        for (const key of gone) this.all().delete(key);
        await this.save(gone);
    }

    /** Runs `run` with saving suspended and saves once at the end, so a burst of changes is one write. */
    async batch<T>(run: () => Promise<T>): Promise<T> {
        this.batches++;
        try {
            return await run();
        } finally {
            this.batches--;
            await this.save([]);
        }
    }

    onChange(cb: (key: string) => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }

    private expiredDue(entry: CacheEntry<D, F>, field: F, expiring: ExpiringField<D>): boolean {
        const now = this.now();
        const fetched = expiring.fetchedAt(entry.data);
        if (fetched > 0 && now < fetched + expiring.maxAge) return false;
        const check = entry.checks[field];
        return !check || check.at < fetched || checkDue(check, now, expiring.maxAge);
    }

    private readChecks(v: unknown): Checks<F> {
        const r = readRecord(v);
        const checks: Checks<F> = {};
        for (const field of this.spec.fields) {
            const c = readRecord(r[field]);
            const at = readOptionalNumber(c.at);
            const result = RESULTS.find((x) => x === c.result);
            if (at !== undefined && result) checks[field] = { at, result };
        }
        return checks;
    }

    private readEntries(v: unknown): Map<string, CacheEntry<D, F>> {
        const entries = new Map<string, CacheEntry<D, F>>();
        for (const [key, raw] of Object.entries(readRecord(v))) {
            if (isRecord(raw)) entries.set(key, { data: this.spec.read(raw.data), checks: this.readChecks(raw.checks) });
        }
        return entries;
    }

    private all(): Map<string, CacheEntry<D, F>> {
        this.entries ??= this.store.get(this.spec.storeKey, (v) => this.readEntries(v)) ?? new Map<string, CacheEntry<D, F>>();
        return this.entries;
    }

    private entryOf(key: string): CacheEntry<D, F> {
        const entries = this.all();
        let entry = entries.get(key);
        if (!entry) {
            entry = { data: this.spec.empty(), checks: {} };
            entries.set(key, entry);
        }
        return entry;
    }

    private async save(changed: readonly string[]): Promise<void> {
        for (const key of changed) this.unsaved.add(key);
        if (this.batches > 0 || this.unsaved.size === 0) return;
        const keys = [...this.unsaved];
        this.unsaved.clear();
        await this.store.set(this.spec.storeKey, Object.fromEntries(this.all()));
        for (const key of keys) for (const cb of this.listeners) cb(key);
    }
}
