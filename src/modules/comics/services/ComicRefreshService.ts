import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { ApiCheckResult, LookupResult } from "../../../shared/api/lookup";
import { BackgroundRuns, recordLookupFailure } from "../../../shared/services/backgroundRuns";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { DeviceSourceCache } from "../../../shared/services/SourceCache";
import { hasTotals } from "../domain/gaps";
import type { ComicEntry } from "../domain/model";
import type { ComicSourceData, ComicSourceField } from "../domain/sourceData";
import { comicIdsOf, type ComicIds, leadSourceKey } from "../domain/sourceKey";
import { adoptSource } from "../domain/sourceMerge";
import type { ComicAnswer, ComicGateway } from "./ComicGateway";
import type { ComicsRead } from "./comicsReader";
import type { ComicsWrite } from "./comicsWriter";

export type ComicRefreshOutcome = "found" | "notfound" | "failed" | "nokey" | "noid";

/** The comics' source cache as the refresh uses it. */
export type ComicCache = Pick<DeviceSourceCache<ComicSourceData, ComicSourceField>, "get" | "patch" | "recordCheck" | "due" | "batch">;

interface Target {
    entry: ComicEntry;
    ids: ComicIds;
    key: string;
}

type Empty = string | number | readonly unknown[];
const filled = (value: Empty): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

const DATA_FIELDS: readonly (keyof ComicSourceData)[] = ["author", "publisher", "kind", "totalChapters", "totalVolumes", "coverUrl", "releaseDate", "url"];

/** The fields of an answer that hold a value: a refresh never empties what the cache holds. */
function valuesOf(data: ComicSourceData): Partial<ComicSourceData> {
    const part: Partial<ComicSourceData> = {};
    for (const key of DATA_FIELDS) if (filled(data[key])) Object.assign(part, { [key]: data[key] });
    return part;
}

/**
 * The note after an answer: the ids it derived written as properties, then `adoptSource` (cover when empty, total
 * chapters only raised, volumes only added); with `replaceCover` the answer's cover replaces a set one, with
 * `coverOnly` (a fetch for the cover alone) totals and volumes stay as they are.
 */
function noteAfter(e: ComicEntry, data: ComicSourceData, ids: ComicIds, replaceCover: boolean, coverOnly: boolean): ComicEntry {
    const withIds = { ...e, malId: e.malId || ids.malId, comicVineId: e.comicVineId || ids.comicVineId, wikidataId: e.wikidataId || ids.wikidataId };
    const after = coverOnly ? { ...withIds, cover: withIds.cover || data.coverUrl } : adoptSource(withIds, data);
    return replaceCover && data.coverUrl ? { ...after, cover: data.coverUrl } : after;
}

/**
 * Fetches source data for comics that carry a source id and keeps it: ids, cover, chapter total and volumes in the
 * note (quietly, only ever additive, a set cover replaced only by `refreshCover`), the rest in the device cache under
 * the comic's first key. A comic without a source id gets no request ("No guessing"). A failed or empty answer changes
 * nothing but the retry state.
 */
export class ComicRefreshService {
    private readonly runs: BackgroundRuns;

    constructor(
        private readonly entries: Pick<ComicsRead, "get">,
        private readonly writer: Pick<ComicsWrite, "saveQuiet" | "flush">,
        private readonly cache: ComicCache,
        private readonly gateway: Pick<ComicGateway, "details">,
        private readonly queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
    ) {
        this.runs = new BackgroundRuns(queue);
    }

    /**
     * A comic was just added from `data`: the cache takes the answer. The note stays as the form saved it, which
     * started from this answer; what the user lowered, emptied or left out there is their choice.
     */
    async adopt(id: string, data: ComicSourceData): Promise<void> {
        const target = this.target(id);
        if (!target) return;
        const { key, entry } = target;
        await this.cache.batch(async () => {
            await this.cache.patch(key, valuesOf(data));
            await this.cache.recordCheck(key, "details", "ok");
            if (entry.cover) await this.cache.recordCheck(key, "cover", "ok");
        });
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
        const wanted: ComicSourceField[] = ["details"];
        if (!target.entry.cover) wanted.push("cover");
        if (!target.entry.totalsLocked && !hasTotals(target.entry)) wanted.push("totals");
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        if (fields.length > 0) this.runs.run(`due:${id}`, () => this.fetch(id, fields));
    }

    /** "Refresh cover" of a card: the one call that replaces a cover the note already has. */
    async refreshCover(id: string): Promise<ComicRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, ["cover"]);
        if (result.status !== "found") return result.status;
        if (!result.value.coverUrl) {
            await this.cache.recordCheck(target.key, "cover", result.value.failed.length > 0 ? "transient" : "notfound");
            return "notfound";
        }
        const note = await this.writeNote(id, result.value, target.ids, true, true);
        if (!note) return "failed";
        await this.cache.recordCheck(leadSourceKey(note) ?? target.key, "cover", "ok");
        return "found";
    }

    /** "Refresh all titles" and the detail's refresh: everything for one comic; fills an empty cover only, never lowers. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        return this.fetch(id, target?.entry.totalsLocked ? ["details", "cover"] : ["details", "cover", "totals"]);
    }

    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void {
        this.queue.stop();
    }

    private target(id: string): Target | null {
        const entry = this.entries.get(id);
        const key = entry ? leadSourceKey(entry) : null;
        return entry && key ? { entry, ids: comicIdsOf(entry), key } : null;
    }

    /** Asks the sources; an answer without a hit is recorded as the check of `fields`. */
    private async lookup(target: Target, fields: readonly ComicSourceField[]): Promise<LookupResult<ComicAnswer>> {
        const result = await this.gateway.details(target.ids);
        if (result.status !== "found") await recordLookupFailure(this.cache, target.key, fields, result);
        return result;
    }

    /** Asks the sources once and keeps the answer for `fields`. `done` when the answer came and the note holds it, else why not. */
    private async fetch(id: string, fields: readonly ComicSourceField[]): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        const { failed, ...data } = result.value;
        const coverOnly = !fields.includes("details") && !fields.includes("totals");
        const note = await this.writeNote(id, data, target.ids, false, coverOnly);
        if (!note) return "unsaved";
        const key = leadSourceKey(note) ?? target.key;
        // a source that failed may hold what is missing: retried soon, never counted as a miss
        const miss: ApiCheckResult = failed.length > 0 ? "transient" : "notfound";
        await this.cache.batch(async () => {
            if (fields.includes("details")) {
                await this.cache.patch(key, valuesOf(data));
                await this.cache.recordCheck(key, "details", failed.length > 0 ? "transient" : "ok");
            }
            if (fields.includes("cover")) await this.cache.recordCheck(key, "cover", note.cover ? "ok" : miss);
            if (fields.includes("totals")) await this.cache.recordCheck(key, "totals", hasTotals(note) ? "ok" : miss);
        });
        return "done";
    }

    /**
     * Writes from the note's current state; the entry as the note now holds it, or null. Queued clicks are written
     * first: a save drops the queued edit of its entry, so it must already be in the state this write starts from.
     */
    private async writeNote(id: string, data: ComicSourceData, ids: ComicIds, replaceCover: boolean, coverOnly: boolean): Promise<ComicEntry | null> {
        await this.writer.flush();
        const before = this.entries.get(id);
        if (!before) return null;
        const after = noteAfter(before, data, ids, replaceCover, coverOnly);
        if (JSON.stringify(after) === JSON.stringify(before)) return before;
        return (await this.writer.saveQuiet(before, after)).ok ? after : null;
    }
}
