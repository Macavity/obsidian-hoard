import type { ApiCheckQueue } from "../api/apiCheckQueue";
import type { ApiCheckResult, LookupResult } from "../api/lookup";
import type { EntryBase } from "../domain/entry";
import type { EntryWrite } from "../storage/EntryWriter";
import { BackgroundRuns, recordLookupFailure } from "./backgroundRuns";
import type { EntryRead } from "./EntryReader";
import type { EntryRefreshOutcome } from "./refreshAll";
import type { DeviceSourceCache } from "./SourceCache";

/** What has a retry state of its own: the cached details, and the cover, which lives in the note. */
export type RefreshField = "details" | "cover";

/** An owner's source cache as the refresh uses it; `F` the owner's fields with a retry state of their own beyond details and cover. */
export type RefreshCache<D, F extends string = never> = Pick<DeviceSourceCache<D, RefreshField | F>, "get" | "patch" | "recordCheck" | "due" | "batch">;

/** An entry the sources can be asked about, and the cache key of its retry state. */
export interface RefreshTarget<E> {
    entry: E;
    key: string;
}

/** The `keys` of `data` that hold a value (a non-empty text or list, a number other than 0): a refresh never empties the cache. */
export function filledValues<D extends object>(data: D, keys: readonly (keyof D)[]): Partial<D> {
    const part: Partial<D> = {};
    for (const key of keys) {
        const value = data[key];
        if (Array.isArray(value) ? value.length > 0 : Boolean(value)) part[key] = value;
    }
    return part;
}

/**
 * The part of an owner's source refresh that is the same for every owner with details and a cover: taking the answer
 * an entry was added from, background fetches for a card in view or an opened detail view, the bookkeeping of an
 * answer in the cache, and the quiet note write. The owner says what an entry is kept under, how it asks (an answer of
 * type `A`) and what an answer changes; fields `F` beyond details and cover (the comics' totals) are asked for by
 * `refreshEntry` when `extrasOf` names them and by `refreshDue` when `missingExtras` names them.
 */
export abstract class EntrySourceRefresh<E extends EntryBase, D extends object, A, F extends string = never> {
    private readonly runs: BackgroundRuns;

    protected constructor(
        private readonly entries: Pick<EntryRead<E>, "get">,
        private readonly writer: Pick<EntryWrite<E>, "saveQuiet" | "flush">,
        protected readonly cache: RefreshCache<D, F>,
        private readonly queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
        /** The fields of the source data the cache keeps. */
        private readonly dataFields: readonly (keyof D)[],
        /** The owner's fields beyond details and cover. */
        private readonly extraFields: readonly F[] = [],
    ) {
        this.runs = new BackgroundRuns(queue);
    }

    /** The cache key of an entry's retry state; null when it has nothing to ask by, so it gets no request. */
    protected abstract keyOf(entry: E): string | null;

    /** The cache key the answer an entry was added from is kept under; null: none. */
    protected abstract adoptKey(entry: E): string | null;

    /** Asks the sources about the entry. */
    protected abstract ask(entry: E): Promise<LookupResult<A>>;

    /**
     * Keeps a found answer for `fields`: in the note, then in the cache. `done` when the note holds it, else `unsaved`.
     */
    protected abstract settle(id: string, target: RefreshTarget<E>, answer: A, fields: readonly (RefreshField | F)[]): Promise<EntryRefreshOutcome>;

    /** The extra fields `entry` lacks, asked for when its detail view opens; none by default. */
    protected missingExtras(_entry: E): readonly F[] {
        return [];
    }

    /** The extra fields a full refresh of `entry` asks for; all by default (an entry that keeps its own, e.g. a locked one, asks fewer). */
    protected extrasOf(_entry: E): readonly F[] {
        return this.extraFields;
    }

    /**
     * An entry was just added from `data`: the cache takes the answer. The note stays as the form saved it, which
     * started from this answer; what the user lowered, emptied or left out there is their choice.
     */
    async adopt(id: string, data: D): Promise<void> {
        const entry = this.entries.get(id);
        const key = entry ? this.adoptKey(entry) : null;
        if (!entry || !key) return;
        await this.keepAnswer(key, entry.cover ? ["details", "cover"] : ["details"], data, true);
    }

    /** A card without a cover became visible. */
    queueCover(id: string): void {
        const target = this.target(id);
        if (target && !target.entry.cover && this.cache.due(target.key, "cover")) this.runs.run(`cover:${id}`, () => this.fetch(id, ["cover"]));
    }

    /** The detail view opened: fetches what is due in the background. */
    refreshDue(id: string): void {
        const target = this.target(id);
        if (!target) return;
        const wanted: (RefreshField | F)[] = target.entry.cover ? ["details"] : ["details", "cover"];
        wanted.push(...this.missingExtras(target.entry));
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        if (fields.length > 0) this.runs.run(`due:${id}`, () => this.fetch(id, fields));
    }

    /** "Refresh all titles" and the detail's refresh: everything for one entry; fills an empty cover only, never lowers. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        return this.fetch(id, ["details", "cover", ...(target ? this.extrasOf(target.entry) : this.extraFields)]);
    }

    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void {
        this.queue.stop();
    }

    /** The entry of `id` with its cache key, or null when it is gone or has nothing to ask by. */
    protected target(id: string): RefreshTarget<E> | null {
        const entry = this.entries.get(id);
        const key = entry ? this.keyOf(entry) : null;
        return entry && key ? { entry, key } : null;
    }

    /** Asks about the target; an answer without a hit is recorded as the check of `fields`. */
    protected async lookup(target: RefreshTarget<E>, fields: readonly (RefreshField | F)[]): Promise<LookupResult<A>> {
        const result = await this.ask(target.entry);
        if (result.status !== "found") await recordLookupFailure(this.cache, target.key, fields, result);
        return result;
    }

    /** Asks once and keeps the answer for `fields`. `done` when the answer came and the note holds it, else why not. */
    protected async fetch(id: string, fields: readonly (RefreshField | F)[]): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        return this.settle(id, target, result.value, fields);
    }

    /**
     * Keeps an answer under `key` for `fields`, in one save: the details' values that are set, and the checks. The cover
     * is found when the note has one (`coverSet`). With `partial` (a source failed and may hold what is missing) the
     * details and a missing cover are retried soon, never counted as a miss. An extra field of `fields` is found when
     * `extraFound` says so.
     */
    protected async keepAnswer(key: string, fields: readonly (RefreshField | F)[], data: D, coverSet: boolean, partial = false, extraFound: (field: F) => boolean = () => false): Promise<void> {
        const miss: ApiCheckResult = partial ? "transient" : "notfound";
        await this.cache.batch(async () => {
            if (fields.includes("details")) {
                await this.cache.patch(key, filledValues(data, this.dataFields));
                await this.cache.recordCheck(key, "details", partial ? "transient" : "ok");
            }
            if (fields.includes("cover")) await this.cache.recordCheck(key, "cover", coverSet ? "ok" : miss);
            for (const field of this.extraFields) if (fields.includes(field)) await this.cache.recordCheck(key, field, extraFound(field) ? "ok" : miss);
        });
    }

    /**
     * Writes `change` of the note's current state; the entry as the note now holds it, or null. Queued clicks are
     * written first: a save drops the queued edit of its entry, so it must already be in the state this write starts from.
     */
    protected async writeNote(id: string, change: (before: E) => E): Promise<E | null> {
        await this.writer.flush();
        const before = this.entries.get(id);
        if (!before) return null;
        const after = change(before);
        if (JSON.stringify(after) === JSON.stringify(before)) return before;
        return (await this.writer.saveQuiet(before, after)).ok ? after : null;
    }
}
