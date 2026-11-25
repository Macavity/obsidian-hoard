import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import { checkResultOf, type ApiCheckResult, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaKind } from "../../../shared/api/mediaTypes";
import type { WatchEntry, WatchType } from "../domain/model";
import { mergeSourceSeasons } from "../domain/seasonMerge";
import type { SourceData, SourceField } from "../domain/sourceData";
import { idsOf, sourceKeyOf, type SourceKey } from "../domain/sourceKey";
import type { SourceCache } from "./SourceCache";
import type { SourceGateway } from "./SourceGateway";
import type { WatchlistRead } from "./WatchlistReader";
import type { WatchlistWrite } from "./WatchlistWriter";

/** What a user can ask to refresh on its own. */
export type RefreshField = "poster" | "rating" | "credits" | "trailer";
export type RefreshOutcome = "found" | "notfound" | "failed" | "nokey" | "noid";
export type EntryRefreshOutcome = "done" | "failed" | "noid";

/** Fields whose values live in the device cache; poster and seasons live in the note. */
type CacheField = "credits" | "studio" | "trailer" | "rating";
const CACHE_FIELDS: readonly CacheField[] = ["credits", "studio", "trailer", "rating"];
/** Tenrai has no director or cast, so an anime never asks for credits. */
const ANIME_CACHE_FIELDS: readonly CacheField[] = ["studio", "trailer", "rating"];
const isCacheField = (f: SourceField): f is CacheField => CACHE_FIELDS.some((c) => c === f);

const KIND: Record<WatchType, MediaKind> = { Movie: "movie", Series: "series", Anime: "anime" };

interface Target {
    entry: WatchEntry;
    key: SourceKey;
}

/** The cache part an answer brings for `field`; null when it has nothing, so a refresh never empties a value. */
function cachePart(field: CacheField, d: MediaDetails, now: number): Partial<SourceData> | null {
    switch (field) {
        case "credits": {
            const part: Partial<SourceData> = {};
            if (d.director.length > 0) part.director = d.director;
            if (d.cast.length > 0) part.cast = d.cast;
            return part.director || part.cast ? part : null;
        }
        case "studio":
            return d.studio.length > 0 ? { studio: d.studio } : null;
        case "trailer":
            return d.trailerUrl ? { trailer: d.trailerUrl } : null;
        case "rating":
            return d.ratings.length > 0 ? { ratings: d.ratings, ratingsAt: now } : null;
    }
}

/**
 * The note after an answer: empty ids filled, the cover filled when empty (`replace`: always), seasons merged
 * additively. Name, type and the user's overrides are never touched.
 */
function noteAfter(e: WatchEntry, d: MediaDetails, replaceCover: boolean, seasons: boolean): WatchEntry {
    const after = { ...e, imdbId: e.imdbId || d.imdbId, tmdbId: e.tmdbId || d.tmdbId, malId: e.malId || d.malId };
    if (d.posterUrl && (replaceCover || !e.cover)) after.cover = d.posterUrl;
    if (seasons && e.type !== "Movie" && d.seasons.length > 0) after.seasons = mergeSourceSeasons(e.seasons, d.seasons);
    return after;
}

/**
 * Fetches source data for entries that carry a source id and keeps it: cover, ids and seasons in the note (quietly,
 * never emptied, a set cover only replaced on request), everything else in the device cache. An entry without a
 * source id gets no request. A failed or empty answer changes nothing but the retry state.
 */
export class SourceRefreshService {
    /** Background tasks queued or running, so a card scrolled past twice asks once. */
    private readonly running = new Set<string>();

    constructor(
        private readonly entries: Pick<WatchlistRead, "get" | "list">,
        private readonly writer: Pick<WatchlistWrite, "saveQuiet">,
        private readonly cache: SourceCache,
        private readonly gateway: Pick<SourceGateway, "details" | "collection" | "hasKey">,
        private readonly queue: Pick<ApiCheckQueue, "enqueue">,
        private readonly now: () => number = Date.now,
    ) {}

    /** A title was just added from `details`: its credits, studio, trailer and ratings go to the cache. */
    async adopt(id: string, details: MediaDetails): Promise<void> {
        const target = this.target(id);
        if (target) await this.storeCache(target, details, this.cacheFieldsOf(target.entry));
    }

    /** The detail view opened: fetches what is due (and an empty cover) in the background. */
    refreshDue(id: string): void {
        const target = this.target(id);
        if (!target) return;
        const wanted: SourceField[] = [...this.cacheFieldsOf(target.entry)];
        if (!target.entry.cover) wanted.push("poster");
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        const collection = target.entry.type === "Movie" && this.cache.due(target.key, "collection");
        if (fields.length > 0) this.background(`due:${id}`, () => this.fetch(id, fields));
        if (collection) this.background(`collection:${id}`, () => this.fetchCollection(id));
    }

    /** A card without a cover became visible. */
    queueCover(id: string): void {
        const target = this.target(id);
        if (!target || target.entry.cover || !this.cache.due(target.key, "poster")) return;
        this.background(`cover:${id}`, () => this.fetch(id, ["poster"]));
    }

    /** At start: series and anime with a source id and no seasons in the note. */
    fillMissingSeasons(): void {
        for (const entry of this.entries.list()) {
            if (entry.type === "Movie" || entry.seasons.length > 0) continue;
            const key = sourceKeyOf(entry);
            if (key && this.cache.due(key, "seasons")) this.background(`seasons:${entry.id}`, () => this.fetch(entry.id, ["seasons"]));
        }
    }

    /** Asked for by the user. `poster` replaces the cover; the others replace cached values only with non-empty ones. */
    async refresh(id: string, what: RefreshField): Promise<RefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target.entry);
        if (result.status !== "found") {
            await this.recordFailure(target.key, [what], result);
            return result.status;
        }
        if (what === "poster") return this.replacePoster(id, target, result.value);
        const kept = await this.storeCache(target, result.value, [what]);
        return kept ? "found" : "notfound";
    }

    /** Everything for one entry: an empty cover filled, seasons merged, cached values renewed. Never empties. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const fields: SourceField[] = ["poster", ...this.cacheFieldsOf(target.entry)];
        if (target.entry.type !== "Movie") fields.push("seasons");
        return (await this.fetch(id, fields)) ? "done" : "failed";
    }

    private target(id: string): Target | null {
        const entry = this.entries.get(id);
        const key = entry ? sourceKeyOf(entry) : null;
        return entry && key ? { entry, key } : null;
    }

    private cacheFieldsOf(entry: WatchEntry): readonly CacheField[] {
        return entry.type === "Anime" ? ANIME_CACHE_FIELDS : CACHE_FIELDS;
    }

    private lookup(entry: WatchEntry): Promise<LookupResult<MediaDetails>> {
        return this.gateway.details(KIND[entry.type], idsOf(entry));
    }

    /**
     * Asks the sources once and keeps what they say for `fields`, from the entry's state at the time of the answer.
     * True when the answer came and the note holds it.
     */
    private async fetch(id: string, fields: readonly SourceField[]): Promise<boolean> {
        const target = this.target(id);
        if (!target) return false;
        const result = await this.lookup(target.entry);
        if (result.status !== "found") {
            await this.recordFailure(target.key, fields, result);
            return false;
        }
        const note = await this.writeNote(id, result.value, false, fields.includes("seasons"));
        if (!note) return false;
        const settled = { entry: note, key: sourceKeyOf(note) ?? target.key };
        // one save for the checks and the cached values of this entry
        await this.cache.batch(async () => {
            if (fields.includes("poster")) await this.cache.recordCheck(settled.key, "poster", note.cover ? "ok" : "notfound");
            if (fields.includes("seasons")) await this.cache.recordCheck(settled.key, "seasons", note.seasons.length > 0 ? "ok" : "notfound");
            await this.storeCache(settled, result.value, fields.filter(isCacheField));
        });
        return true;
    }

    private async replacePoster(id: string, target: Target, d: MediaDetails): Promise<RefreshOutcome> {
        if (!d.posterUrl) {
            await this.cache.recordCheck(target.key, "poster", "notfound");
            return "notfound";
        }
        const note = await this.writeNote(id, d, true, false);
        if (!note) return "failed";
        await this.cache.recordCheck(sourceKeyOf(note) ?? target.key, "poster", "ok");
        return "found";
    }

    /** Writes ids, cover and seasons from the note's current state; the entry as the note now holds it, or null. */
    private async writeNote(id: string, d: MediaDetails, replaceCover: boolean, seasons: boolean): Promise<WatchEntry | null> {
        const before = this.entries.get(id);
        if (!before) return null;
        const after = noteAfter(before, d, replaceCover, seasons);
        if (JSON.stringify(after) === JSON.stringify(before)) return before;
        return (await this.writer.saveQuiet(before, after)).ok ? after : null;
    }

    /**
     * Patches what the answer has for `fields` and records each field's check. A missing film studio without a TMDB
     * key waits for a key. True when anything was kept.
     */
    private async storeCache(target: Target, d: MediaDetails, fields: readonly CacheField[]): Promise<boolean> {
        const now = this.now();
        const parts = fields.map((field) => ({ field, part: cachePart(field, d, now) }));
        const merged: Partial<SourceData> = {};
        for (const { part } of parts) Object.assign(merged, part);
        const kept = parts.some((p) => p.part);
        await this.cache.batch(async () => {
            if (kept) await this.cache.patch(target.key, merged);
            for (const { field, part } of parts) await this.cache.recordCheck(target.key, field, part ? "ok" : this.missOf(field, target.entry));
        });
        return kept;
    }

    private missOf(field: CacheField, entry: WatchEntry): ApiCheckResult {
        return field === "studio" && entry.type !== "Anime" && !this.gateway.hasKey("tmdb") ? "nokey" : "notfound";
    }

    private async recordFailure(key: SourceKey, fields: readonly SourceField[], result: LookupResult<unknown>): Promise<void> {
        const check = checkResultOf(result);
        if (check) for (const field of fields) await this.cache.recordCheck(key, field, check);
    }

    /** A film's TMDB collection id; never asked for a series or an anime, whose TMDB id is no movie id. */
    private async fetchCollection(id: string): Promise<void> {
        const target = this.target(id);
        if (target?.entry.type !== "Movie") return;
        const result = await this.gateway.collection(idsOf(target.entry));
        if (result.status === "found") await this.cache.patch(target.key, { collectionId: result.value.id });
        await this.cache.recordCheck(target.key, "collection", checkResultOf(result) ?? "ok");
    }

    private background(tag: string, task: () => Promise<unknown>): void {
        if (this.running.has(tag)) return;
        this.running.add(tag);
        void this.queue
            .enqueue(task)
            .catch((error: unknown) => console.error("[Hoard] could not refresh source data", error))
            .finally(() => this.running.delete(tag));
    }
}
