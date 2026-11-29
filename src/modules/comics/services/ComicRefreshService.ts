import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { LookupResult } from "../../../shared/api/lookup";
import { recordLookupFailure } from "../../../shared/services/backgroundRuns";
import { EntrySourceRefresh, type RefreshCache, type RefreshField } from "../../../shared/services/EntrySourceRefresh";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { ComicEntry } from "../domain/model";
import type { ComicSourceData } from "../domain/sourceData";
import { comicIdsOf, type ComicIds, leadSourceKey } from "../domain/sourceKey";
import { adoptSource } from "../domain/sourceMerge";
import type { ComicAnswer, ComicGateway } from "./ComicGateway";
import type { ComicsRead } from "./comicsReader";
import type { ComicsWrite } from "./comicsWriter";

export type ComicRefreshOutcome = "found" | "notfound" | "failed" | "nokey" | "noid";

/** The comics' source cache as the refresh uses it. */
export type ComicCache = RefreshCache<ComicSourceData>;

interface Target {
    entry: ComicEntry;
    ids: ComicIds;
    key: string;
}

const DATA_FIELDS: readonly (keyof ComicSourceData)[] = ["author", "publisher", "kind", "totalChapters", "totalVolumes", "coverUrl", "releaseDate", "url"];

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
export class ComicRefreshService extends EntrySourceRefresh<ComicEntry, ComicSourceData, Target> {
    constructor(
        entries: Pick<ComicsRead, "get">,
        writer: Pick<ComicsWrite, "saveQuiet" | "flush">,
        cache: ComicCache,
        private readonly gateway: Pick<ComicGateway, "details">,
        queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
    ) {
        super(entries, writer, cache, queue, DATA_FIELDS);
    }

    /** "Refresh cover" of a card: the one call that replaces a cover the note already has. */
    async refreshCover(id: string): Promise<ComicRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, ["cover"]);
        if (result.status !== "found") return result.status;
        const data = result.value;
        if (!data.coverUrl) {
            await this.cache.recordCheck(target.key, "cover", data.failed.length > 0 ? "transient" : "notfound");
            return "notfound";
        }
        const note = await this.writeNote(id, (e) => noteAfter(e, data, target.ids, true, true));
        if (!note) return "failed";
        await this.cache.recordCheck(leadSourceKey(note) ?? target.key, "cover", "ok");
        return "found";
    }

    protected target(id: string): Target | null {
        const entry = this.entries.get(id);
        const key = entry ? leadSourceKey(entry) : null;
        return entry && key ? { entry, ids: comicIdsOf(entry), key } : null;
    }

    protected adoptKey(entry: ComicEntry): string | null {
        return leadSourceKey(entry);
    }

    /** Asks the sources; an answer without a hit is recorded as the check of `fields`. */
    private async lookup(target: Target, fields: readonly RefreshField[]): Promise<LookupResult<ComicAnswer>> {
        const result = await this.gateway.details(target.ids);
        if (result.status !== "found") await recordLookupFailure(this.cache, target.key, fields, result);
        return result;
    }

    protected async fetch(id: string, fields: readonly RefreshField[]): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        const { failed, ...data } = result.value;
        const note = await this.writeNote(id, (e) => noteAfter(e, data, target.ids, false, !fields.includes("details")));
        if (!note) return "unsaved";
        // a source that failed may hold what is missing: retried soon, never counted as a miss
        await this.keepAnswer(leadSourceKey(note) ?? target.key, fields, data, note.cover !== "", failed.length > 0);
        return "done";
    }
}
