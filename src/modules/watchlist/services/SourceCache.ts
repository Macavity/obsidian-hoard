import type { ApiCheckResult } from "../../../shared/api/lookup";
import type { RatingKind, SourceRating } from "../../../shared/api/mediaTypes";
import { readList, readOptionalNumber, readRecord, readString, readStringList } from "../../../shared/domain/read";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { isRecord } from "../../../shared/util/isRecord";
import type { SourceKey } from "../domain/sourceKey";
import { emptySourceData, type SourceData, type SourceField } from "../domain/sourceData";

const STORE_KEY = "sources";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const RATING_MAX_AGE = 30 * DAY;

/** How long a check result holds before the field is due again. ok and nokey hold until something else changes. */
const RETRY_AFTER: Record<ApiCheckResult, number> = {
    ok: Number.POSITIVE_INFINITY,
    transient: HOUR,
    notfound: 7 * DAY,
    nokey: Number.POSITIVE_INFINITY,
};

interface Check { at: number; result: ApiCheckResult }
type Checks = Partial<Record<SourceField, Check>>;
interface CacheEntry { data: SourceData; checks: Checks }

const FIELDS: readonly SourceField[] = ["poster", "seasons", "credits", "studio", "trailer", "rating", "collection"];
const RESULTS: readonly ApiCheckResult[] = ["ok", "notfound", "transient", "nokey"];
const RATING_KINDS: readonly RatingKind[] = ["imdb", "rt", "mal"];

/** Whether the cache already holds the value; poster and seasons live in the note, so only their checks count. */
const HAS_VALUE: Partial<Record<SourceField, (d: SourceData) => boolean>> = {
    credits: (d) => d.director.length > 0 || d.cast.length > 0,
    studio: (d) => d.studio.length > 0,
    trailer: (d) => d.trailer !== "",
    collection: (d) => d.collectionId !== null,
};

function readRating(v: unknown): SourceRating | undefined {
    const r = readRecord(v);
    const kind = RATING_KINDS.find((k) => k === r.kind);
    const value = readOptionalNumber(r.value);
    if (!kind || value === undefined) return undefined;
    return { kind, value, votes: readOptionalNumber(r.votes) ?? 0 };
}

function readData(v: unknown): SourceData {
    const r = readRecord(v);
    const collectionId = readOptionalNumber(r.collectionId);
    return {
        director: readStringList(r.director),
        cast: readStringList(r.cast),
        studio: readStringList(r.studio),
        trailer: readString(r.trailer),
        ratings: readList(r.ratings, readRating),
        ratingsAt: readOptionalNumber(r.ratingsAt) ?? 0,
        collectionId: collectionId ?? null,
    };
}

function readChecks(v: unknown): Checks {
    const r = readRecord(v);
    const checks: Checks = {};
    for (const field of FIELDS) {
        const c = readRecord(r[field]);
        const at = readOptionalNumber(c.at);
        const result = RESULTS.find((x) => x === c.result);
        if (at !== undefined && result) checks[field] = { at, result };
    }
    return checks;
}

function readEntries(v: unknown): Map<SourceKey, CacheEntry> {
    const entries = new Map<SourceKey, CacheEntry>();
    for (const [key, raw] of Object.entries(readRecord(v))) {
        if (isRecord(raw)) entries.set(key, { data: readData(raw.data), checks: readChecks(raw.checks) });
    }
    return entries;
}

const checkDue = (check: Check, now: number, okHolds: number): boolean =>
    now >= check.at + (check.result === "ok" ? okHolds : RETRY_AFTER[check.result]);

/**
 * Device-local cache of what the sources said, keyed by source id, with a retry state per field. A found value is
 * final, except the rating, which is due again 30 days after it was fetched. A network failure is retried after an
 * hour, a miss after seven days, a missing key only after `resetNoKey`.
 */
export class SourceCache {
    private entries: Map<SourceKey, CacheEntry> | undefined;
    private readonly listeners = new Set<(key: SourceKey) => void>();
    /** Open `batch` calls; while any is open, changes wait for the one save at the end. */
    private batches = 0;
    private readonly unsaved = new Set<SourceKey>();

    constructor(
        private readonly store: Pick<LocalStore, "get" | "set">,
        private readonly now: () => number,
    ) {}

    get(key: SourceKey): SourceData | undefined {
        const data = this.all().get(key)?.data;
        return data && structuredClone(data);
    }

    async patch(key: SourceKey, part: Partial<SourceData>): Promise<void> {
        const entry = this.entryOf(key);
        entry.data = { ...entry.data, ...structuredClone(part) };
        await this.save([key]);
    }

    async recordCheck(key: SourceKey, field: SourceField, result: ApiCheckResult): Promise<void> {
        this.entryOf(key).checks[field] = { at: this.now(), result };
        await this.save([key]);
    }

    due(key: SourceKey, field: SourceField): boolean {
        const entry = this.all().get(key);
        if (!entry) return true;
        if (field === "rating") return this.ratingDue(entry);
        if (HAS_VALUE[field]?.(entry.data)) return false;
        const check = entry.checks[field];
        return !check || checkDue(check, this.now(), RETRY_AFTER.ok);
    }

    /** A key was set or changed: every field that waited for one is due again. */
    async resetNoKey(): Promise<void> {
        const changed: SourceKey[] = [];
        for (const [key, entry] of this.all()) {
            const waiting = FIELDS.filter((field) => entry.checks[field]?.result === "nokey");
            for (const field of waiting) delete entry.checks[field];
            if (waiting.length > 0) changed.push(key);
        }
        await this.save(changed);
    }

    /** Drops every key not in `keep`, i.e. the cached data of titles no longer in the vault. */
    async prune(keep: ReadonlySet<SourceKey>): Promise<void> {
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

    onChange(cb: (key: SourceKey) => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }

    private ratingDue(entry: CacheEntry): boolean {
        const now = this.now();
        const fetched = entry.data.ratingsAt;
        if (fetched > 0 && now < fetched + RATING_MAX_AGE) return false;
        const check = entry.checks.rating;
        return !check || check.at < fetched || checkDue(check, now, RATING_MAX_AGE);
    }

    private all(): Map<SourceKey, CacheEntry> {
        this.entries ??= this.store.get(STORE_KEY, readEntries) ?? new Map<SourceKey, CacheEntry>();
        return this.entries;
    }

    private entryOf(key: SourceKey): CacheEntry {
        const entries = this.all();
        let entry = entries.get(key);
        if (!entry) {
            entry = { data: emptySourceData(), checks: {} };
            entries.set(key, entry);
        }
        return entry;
    }

    private async save(changed: readonly SourceKey[]): Promise<void> {
        for (const key of changed) this.unsaved.add(key);
        if (this.batches > 0 || this.unsaved.size === 0) return;
        const keys = [...this.unsaved];
        this.unsaved.clear();
        await this.store.set(STORE_KEY, Object.fromEntries(this.all()));
        for (const key of keys) for (const cb of this.listeners) cb(key);
    }
}
