import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import { checkResultOf, found, NOT_FOUND, type ApiCheckResult, type LookupResult } from "../../../shared/api/lookup";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { BackgroundRuns, recordLookupFailure } from "../../../shared/services/backgroundRuns";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { MediaDetails, MediaKind } from "../../../shared/api/mediaTypes";
import type { WatchEntry, WatchType } from "../domain/model";
import { undatedSeasons } from "../domain/gaps";
import { couldDeliver, mergeRatings, seasonsInDoubt } from "../domain/ranking";
import { fillSeasonDates, mergeSourceSeasons } from "../domain/seasonMerge";
import type { SourceData, SourceField } from "../domain/sourceData";
import { idsOf, sourceKeyOf, type SourceKey } from "../domain/sourceKey";
import type { SourceCache } from "./SourceCache";
import type { SourceGateway } from "./SourceGateway";
import type { WatchlistRead } from "./WatchlistReader";
import type { WatchlistWrite } from "./WatchlistWriter";

/** What a user can ask to refresh on its own. */
export type RefreshField = "poster" | "rating" | "credits" | "trailer";
export type RefreshOutcome = "found" | "notfound" | "failed" | "nokey" | "noid";
export type { EntryRefreshOutcome };

/** Fields whose values live in the device cache; poster and seasons live in the note. */
type CacheField = "credits" | "studio" | "trailer" | "rating";
const CACHE_FIELDS: readonly CacheField[] = ["credits", "studio", "trailer", "rating"];
/** Tenrai has no director or cast, so an anime never asks for credits. */
const ANIME_CACHE_FIELDS: readonly CacheField[] = ["studio", "trailer", "rating"];
const isCacheField = (f: SourceField): f is CacheField => CACHE_FIELDS.some((c) => c === f);

const KIND: Record<WatchType, MediaKind> = { Movie: "movie", Series: "series", Anime: "anime" };

/**
 * The season checks an entry asks for: seasons of every series and anime (whether they are due is the cache's
 * call), their dates only once the note has seasons, so a title the sources know no seasons of is not asked again
 * for dates on every open.
 */
function seasonFieldsOf(entry: WatchEntry): SourceField[] {
    if (entry.type === "Movie") return [];
    if (entry.seasonsLocked) return entry.seasons.length > 0 ? ["seasonDates"] : [];
    return entry.seasons.length > 0 ? ["seasons", "seasonDates"] : ["seasons"];
}

/** A note write: the state it started from and the note after it. */
interface Written {
    before: WatchEntry;
    after: WatchEntry;
}

interface Target {
    entry: WatchEntry;
    key: SourceKey;
}

/**
 * The ratings part: per kind the new value, else the held one. After a failed rating source the answer only fills
 * kinds the cache lacks and keeps the fetch time, so a full value (votes, Rotten Tomatoes) is not traded for a
 * lesser one and the rating stays due.
 */
function ratingPart(d: MediaDetails, held: SourceData | undefined, now: number): Partial<SourceData> | null {
    const before = held?.ratings ?? [];
    if (!couldDeliver("rating", d.failed ?? [])) return d.ratings.length > 0 ? { ratings: mergeRatings(before, d.ratings), ratingsAt: now } : null;
    const added = d.ratings.filter((r) => !before.some((h) => h.kind === r.kind));
    return added.length > 0 ? { ratings: mergeRatings(before, added) } : null;
}

/** The cache part an answer brings for `field`; null when it has nothing, so a refresh never empties a value. */
function cachePart(field: CacheField, d: MediaDetails, held: SourceData | undefined, now: number): Partial<SourceData> | null {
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
            return ratingPart(d, held, now);
    }
}

/** Whether an answer's seasons go into the note: merged (or, for a locked note, only empty dates filled), or not at all. */
type SeasonMerge = "none" | "merge";

/**
 * The note after an answer: empty ids filled, the cover filled when empty (`replace`: always), seasons merged
 * additively. Name, type and the user's overrides are never touched.
 */
function noteAfter(e: WatchEntry, d: MediaDetails, replaceCover: boolean, seasons: SeasonMerge): WatchEntry {
    const after = { ...e, imdbId: e.imdbId || d.imdbId, tmdbId: e.tmdbId || d.tmdbId, malId: e.malId || d.malId };
    if (d.posterUrl && (replaceCover || !e.cover)) after.cover = d.posterUrl;
    if (seasons !== "none" && takesSeasons(e, d)) after.seasons = (e.seasonsLocked ? fillSeasonDates : mergeSourceSeasons)(e.seasons, d.seasons);
    return after;
}

/**
 * Whether the answer's seasons go into the note `e`. A source ranked at or above the one the seasons came from may
 * name them differently: with one of those down, only a note without seasons takes them.
 */
function takesSeasons(e: WatchEntry, d: MediaDetails): boolean {
    const whole = !seasonsInDoubt(d) || e.seasons.length === 0;
    return whole && e.type !== "Movie" && d.seasons.length > 0;
}

/**
 * Fetches source data for entries that carry a source id and keeps it: cover, ids and seasons in the note (quietly,
 * never emptied, a set cover only replaced on request), everything else in the device cache. An entry without a
 * source id gets no request. A failed or empty answer changes nothing but the retry state.
 */
export class SourceRefreshService {
    /** Background tasks, so a card scrolled past twice asks once. */
    private readonly runs: BackgroundRuns;

    constructor(
        private readonly entries: Pick<WatchlistRead, "get" | "list">,
        private readonly writer: Pick<WatchlistWrite, "saveQuiet" | "flush">,
        private readonly cache: SourceCache,
        private readonly gateway: Pick<SourceGateway, "details" | "hasKey" | "collection">,
        queue: Pick<ApiCheckQueue, "enqueue">,
        private readonly now: () => number = Date.now,
    ) {
        this.runs = new BackgroundRuns(queue);
    }

    /**
     * A title was just added from `details`: its credits, studio, trailer and ratings go to the cache. Seasons in the
     * answer count as checked, so the first open after the add does not ask (and append) them again.
     */
    async adopt(id: string, details: MediaDetails): Promise<void> {
        const target = this.target(id);
        if (!target) return;
        await this.cache.batch(async () => {
            if (target.entry.type !== "Movie" && details.seasons.length > 0) await this.recordSeasonChecks(target, true, details, true);
            await this.storeCache(target, details, this.cacheFieldsOf(target.entry));
        });
    }

    /**
     * The TMDB collection of a film: from the cache while the check holds, else asked once and kept. A miss or a
     * failure never drops a held collection; a series or a film without a source id is never asked.
     */
    async collection(entry: WatchEntry): Promise<LookupResult<TmdbCollection>> {
        const key = entry.type === "Movie" ? sourceKeyOf(entry) : null;
        if (!key) return NOT_FOUND;
        const held = this.cache.get(key)?.collection ?? null;
        if (!this.cache.due(key, "collection")) return held ? found(held) : NOT_FOUND;
        const result = await this.gateway.collection(idsOf(entry));
        await this.cache.batch(async () => {
            if (result.status === "found") await this.cache.patch(key, { collection: result.value });
            await this.cache.recordCheck(key, "collection", checkResultOf(result) ?? "ok");
        });
        if (result.status !== "found" && held) return found(held);
        return result;
    }

    /** The detail view opened: fetches what is due (and an empty cover, missing seasons) in the background. */
    refreshDue(id: string): void {
        const target = this.target(id);
        if (!target) return;
        const wanted: SourceField[] = [...this.cacheFieldsOf(target.entry)];
        if (!target.entry.cover) wanted.push("poster");
        wanted.push(...seasonFieldsOf(target.entry));
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        if (fields.length > 0) this.background(`due:${id}`, () => this.fetch(id, fields, "merge"));
    }

    /** A card without a cover became visible. */
    queueCover(id: string): void {
        const target = this.target(id);
        if (!target || target.entry.cover || !this.cache.due(target.key, "poster")) return;
        this.background(`cover:${id}`, () => this.fetch(id, ["poster"], "none"));
    }

    /** Asked for by the user. `poster` replaces the cover; the others replace cached values only with non-empty ones. */
    async refresh(id: string, what: RefreshField): Promise<RefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, [what]);
        if (result.status !== "found") return result.status;
        if (what === "poster") return this.replacePoster(id, target, result.value);
        const kept = await this.storeCache(target, result.value, [what]);
        return kept ? "found" : "notfound";
    }

    /** Everything for one entry: an empty cover filled, seasons merged, cached values renewed. Never empties. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const fields: SourceField[] = ["poster", ...this.cacheFieldsOf(target.entry)];
        fields.push(...seasonFieldsOf(target.entry));
        return this.fetch(id, fields, "merge");
    }

    private target(id: string): Target | null {
        const entry = this.entries.get(id);
        const key = entry ? sourceKeyOf(entry) : null;
        return entry && key ? { entry, key } : null;
    }

    private cacheFieldsOf(entry: WatchEntry): readonly CacheField[] {
        return entry.type === "Anime" ? ANIME_CACHE_FIELDS : CACHE_FIELDS;
    }

    /** Asks the sources; an answer without a hit is recorded as the check of `fields`. */
    private async lookup(target: Target, fields: readonly SourceField[]): Promise<LookupResult<MediaDetails>> {
        const result = await this.gateway.details(KIND[target.entry.type], idsOf(target.entry));
        if (result.status !== "found") await this.recordFailure(target.key, fields, result);
        return result;
    }

    /**
     * Asks the sources once and keeps what they say for `fields`, from the entry's state at the time of the answer.
     * `done` when the answer came and the note holds it, else why not. `merge` says how asked-for seasons go in.
     */
    private async fetch(id: string, fields: readonly SourceField[], merge: SeasonMerge): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        const seasonsAsked = fields.includes("seasons") || fields.includes("seasonDates");
        const written = await this.writeNote(id, result.value, false, seasonsAsked ? merge : "none");
        if (!written) return "unsaved";
        const note = written.after;
        const settled = { entry: note, key: sourceKeyOf(note) ?? target.key };
        // one save for the checks and the cached values of this entry
        await this.cache.batch(async () => {
            const miss = couldDeliver("poster", result.value.failed ?? []) ? "transient" : "notfound";
            if (fields.includes("poster")) await this.cache.recordCheck(settled.key, "poster", note.cover ? "ok" : miss);
            if (seasonsAsked) await this.recordSeasonChecks(settled, fields.includes("seasons") && takesSeasons(written.before, result.value), result.value, fields.includes("seasons"));
            await this.storeCache(settled, result.value, fields.filter(isCacheField));
        });
        return "done";
    }

    /**
     * The checks of the seasons and of their dates. Seasons are `ok` when the answer's seasons went into the note; a
     * broken-off anime chain is `transient` (the parts before the failed link are in, the rest is asked again).
     * Dates are checked only for a note with seasons: `ok` when all but the newest season are dated. The seasons check is
     * recorded only when the seasons were asked (a locked note asks for its dates alone).
     */
    private async recordSeasonChecks(settled: Target, merged: boolean, d: MediaDetails, seasonsAsked: boolean): Promise<void> {
        const miss: ApiCheckResult = couldDeliver("seasons", d.failed ?? []) ? "transient" : "notfound";
        const seasons: ApiCheckResult = d.partialSeasons ? "transient" : merged ? "ok" : miss;
        if (seasonsAsked) await this.cache.recordCheck(settled.key, "seasons", seasons);
        if (settled.entry.seasons.length === 0) return;
        await this.cache.recordCheck(settled.key, "seasonDates", undatedSeasons(settled.entry.seasons) ? miss : "ok");
    }

    private async replacePoster(id: string, target: Target, d: MediaDetails): Promise<RefreshOutcome> {
        if (!d.posterUrl) {
            await this.cache.recordCheck(target.key, "poster", "notfound");
            return "notfound";
        }
        const written = await this.writeNote(id, d, true, "none");
        if (!written) return "failed";
        await this.cache.recordCheck(sourceKeyOf(written.after) ?? target.key, "poster", "ok");
        return "found";
    }

    /**
     * Writes ids, cover and seasons from the note's current state; the state it started from and the entry as the
     * note now holds it, or null.
     * Queued episode clicks are written first: a save drops the queued edit of its entry, so it must already be in
     * the state this write starts from.
     */
    private async writeNote(id: string, d: MediaDetails, replaceCover: boolean, seasons: SeasonMerge): Promise<Written | null> {
        await this.writer.flush();
        const before = this.entries.get(id);
        if (!before) return null;
        const after = noteAfter(before, d, replaceCover, seasons);
        if (JSON.stringify(after) === JSON.stringify(before)) return { before, after: before };
        return (await this.writer.saveQuiet(before, after)).ok ? { before, after } : null;
    }

    /**
     * Patches what the answer has for `fields` and records each field's check. A missing film studio without a TMDB
     * key waits for a key; a field whose source failed is retried soon instead of counting as a miss. True when
     * anything was kept.
     */
    private async storeCache(target: Target, d: MediaDetails, fields: readonly CacheField[]): Promise<boolean> {
        const now = this.now();
        const held = this.cache.get(target.key);
        const failed = d.failed ?? [];
        const parts = fields.map((field) => ({ field, part: cachePart(field, d, held, now) }));
        const checkOf = (field: CacheField, kept: boolean): ApiCheckResult => {
            const down = couldDeliver(field, failed);
            if (kept && !(down && field === "rating")) return "ok";
            return down ? "transient" : this.missOf(field, target.entry);
        };
        const merged: Partial<SourceData> = {};
        for (const { part } of parts) Object.assign(merged, part);
        const kept = parts.some((p) => p.part);
        await this.cache.batch(async () => {
            if (kept) await this.cache.patch(target.key, merged);
            for (const { field, part } of parts) await this.cache.recordCheck(target.key, field, checkOf(field, part !== null));
        });
        return kept;
    }

    private missOf(field: CacheField, entry: WatchEntry): ApiCheckResult {
        return field === "studio" && entry.type !== "Anime" && !this.gateway.hasKey("tmdb") ? "nokey" : "notfound";
    }

    private recordFailure(key: SourceKey, fields: readonly SourceField[], result: LookupResult<unknown>): Promise<void> {
        return recordLookupFailure(this.cache, key, fields, result);
    }

    private background(tag: string, task: () => Promise<unknown>): void {
        this.runs.run(tag, task);
    }
}
