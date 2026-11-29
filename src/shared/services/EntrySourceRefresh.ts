import type { ApiCheckQueue } from "../api/apiCheckQueue";
import type { ApiCheckResult } from "../api/lookup";
import type { EntryBase } from "../domain/entry";
import type { EntryWrite } from "../storage/EntryWriter";
import { BackgroundRuns } from "./backgroundRuns";
import type { EntryRead } from "./EntryReader";
import type { EntryRefreshOutcome } from "./refreshAll";
import type { DeviceSourceCache } from "./SourceCache";

/** What has a retry state of its own: the cached details, and the cover, which lives in the note. */
export type RefreshField = "details" | "cover";

/** An owner's source cache as the refresh uses it. */
export type RefreshCache<D> = Pick<DeviceSourceCache<D, RefreshField>, "get" | "patch" | "recordCheck" | "due" | "batch">;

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
 * answer in the cache, and the quiet note write. The owner says what an entry's target is and how it asks.
 */
export abstract class EntrySourceRefresh<E extends EntryBase, D extends object, T extends RefreshTarget<E>> {
    private readonly runs: BackgroundRuns;

    protected constructor(
        protected readonly entries: Pick<EntryRead<E>, "get">,
        private readonly writer: Pick<EntryWrite<E>, "saveQuiet" | "flush">,
        protected readonly cache: RefreshCache<D>,
        private readonly queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
        /** The fields of the source data the cache keeps. */
        private readonly dataFields: readonly (keyof D)[],
    ) {
        this.runs = new BackgroundRuns(queue);
    }

    /** The entry of `id` with what it is asked by, or null when it has nothing to ask by. */
    protected abstract target(id: string): T | null;

    /** The cache key the answer an entry was added from is kept under; null: none. */
    protected abstract adoptKey(entry: E): string | null;

    /** Asks once and keeps the answer for `fields`. `done` when the answer came and the note holds it, else why not. */
    protected abstract fetch(id: string, fields: readonly RefreshField[]): Promise<EntryRefreshOutcome>;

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
        const wanted: RefreshField[] = target.entry.cover ? ["details"] : ["details", "cover"];
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        if (fields.length > 0) this.runs.run(`due:${id}`, () => this.fetch(id, fields));
    }

    /** "Refresh all titles" and the detail's refresh: everything for one entry; fills an empty cover only, never lowers. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        return this.fetch(id, ["details", "cover"]);
    }

    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void {
        this.queue.stop();
    }

    /**
     * Keeps an answer under `key` for `fields`, in one save: the details' values that are set, and the checks. The cover
     * is found when the note has one (`coverSet`). With `partial` (a source failed and may hold what is missing) the
     * details and a missing cover are retried soon, never counted as a miss.
     */
    protected async keepAnswer(key: string, fields: readonly RefreshField[], data: D, coverSet: boolean, partial = false): Promise<void> {
        const miss: ApiCheckResult = partial ? "transient" : "notfound";
        await this.cache.batch(async () => {
            if (fields.includes("details")) {
                await this.cache.patch(key, filledValues(data, this.dataFields));
                await this.cache.recordCheck(key, "details", partial ? "transient" : "ok");
            }
            if (fields.includes("cover")) await this.cache.recordCheck(key, "cover", coverSet ? "ok" : miss);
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
