import { anilistMangaToMal } from "../../../shared/api/anilistLink";
import { lookupOfError } from "../../../shared/api/apiError";
import type { ComicDetails, ComicHit, ComicSource } from "../../../shared/api/comicTypes";
import { comicVineDetails, pingComicVine, searchComicVine } from "../../../shared/api/comicVineApi";
import { createThrottle, type Http } from "../../../shared/api/http";
import { attempt, FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { resolveTenraiEndpoint, searchTenraiManga, TENRAI_GAP_MS, tenraiMangaDetails } from "../../../shared/api/tenraiApi";
import { createWikidataQueue, searchWikidata, wikidataBusy, wikidataDetails } from "../../../shared/api/wikidataApi";
import type { ComicLink } from "../domain/comicLink";
import { composeComic } from "../domain/ranking";
import type { ComicSourceData } from "../domain/sourceData";
import type { ComicIds } from "../domain/sourceKey";

/**
 * Minimum gap between two Wikidata requests. Wikimedia answered 429 (Retry-After 39 s) after about five requests in a
 * burst, and a search costs up to three; at 500 ms a search with its details stays within a few seconds.
 */
export const WIKIDATA_GAP_MS = 500;
/** Minimum gap between two Comic Vine requests: 200 per resource and hour, and bursts are blocked. */
export const COMIC_VINE_GAP_MS = 1000;

/** Runs one request after the other, spaced; see `createThrottle`. */
export type Pace = <T>(task: () => Promise<T>) => Promise<T>;

/** One pace per source; all requests of a source go through its pace. */
export interface ComicPacing {
    tenrai: Pace;
    comicVine: Pace;
    wikidata: Pace;
}

/** The paces of the comic sources; `tenrai` can be shared with the watchlist, which asks the same service. */
export function comicPacing(tenrai: Pace = createThrottle(TENRAI_GAP_MS)): ComicPacing {
    return { tenrai, comicVine: createThrottle(COMIC_VINE_GAP_MS), wikidata: createWikidataQueue(WIKIDATA_GAP_MS) };
}

/** The keys, read on every request so a changed key counts at once. Never logged, never put into an error. */
export type ComicKeys = () => { comicVine: string; tenrai: string };

/** The composed record of the sources, and those that failed while another answered. */
export interface ComicAnswer extends ComicSourceData {
    failed: ComicSource[];
}

/** What a pasted link leads to; `nomal`: an AniList manga without a MyAnimeList id, which cannot be added. */
export type ComicLinkResult = LookupResult<ComicDetails> | { status: "nomal" };

export type ComicPing = "ok" | "invalid" | "failed" | "nokey";

/** The order hits are listed in, which is the ranking. */
const ORDER: readonly ComicSource[] = ["tenrai", "comicvine", "wikidata"];

type Asked = readonly [ComicSource, LookupResult<ComicDetails>];
/** A source's search, or why it was not asked: no key, or a busy Wikidata. */
type Searcher = ((query: string, live: () => boolean) => Promise<ComicHit[]>) | null;

/** Drops a Wikidata hit that is a Comic Vine hit of the same search; nothing else is merged. */
function withoutTwins(bySource: ReadonlyMap<ComicSource, ComicHit[]>): ComicHit[] {
    const volumes = new Set((bySource.get("comicvine") ?? []).map((h) => h.comicVineId));
    return ORDER.flatMap((source) => {
        const hits = bySource.get(source) ?? [];
        return source === "wikidata" ? hits.filter((h) => !h.comicVineId || !volumes.has(h.comicVineId)) : hits;
    });
}

/**
 * The one door to the comic sources (docs/data-sources.md): Tenrai and Wikidata without a key, Comic Vine with one.
 * Every request of a source goes through its pace. A source that fails is skipped for that request and named; the
 * others still answer.
 */
export class ComicGateway {
    /** Counts searches; a Wikidata search that is no longer the newest stops asking. */
    private searches = 0;

    constructor(
        private readonly http: Http,
        private readonly keys: ComicKeys,
        private readonly endpoint: () => string,
        private readonly pace: ComicPacing = comicPacing(),
    ) {}

    hasKey(): boolean {
        return this.comicVineKey() !== "";
    }

    /**
     * Asks every available source at once; hits in the order Tenrai, Comic Vine, Wikidata. `skipped` names the sources
     * that were not asked (no key, Wikidata busy) or failed. Throws the first error when every asked source failed.
     */
    async search(query: string): Promise<{ hits: ComicHit[]; skipped: ComicSource[] }> {
        const mine = ++this.searches;
        const live = (): boolean => mine === this.searches;
        const skipped: ComicSource[] = [];
        const asked = ORDER.flatMap((source) => {
            const run = this.searcher(source);
            if (!run) skipped.push(source);
            return run ? [{ source, answer: run(query, live) }] : [];
        });
        const settled = await Promise.allSettled(asked.map((a) => a.answer));
        const bySource = new Map<ComicSource, ComicHit[]>();
        const errors: unknown[] = [];
        settled.forEach((result, i) => {
            const source = asked[i]?.source ?? "tenrai";
            if (result.status === "rejected") {
                skipped.push(source);
                errors.push(result.reason);
                return;
            }
            bySource.set(source, result.value);
            if (source === "wikidata" && result.value.length === 0 && wikidataBusy(this.http)) skipped.push(source);
        });
        if (asked.length > 0 && errors.length === asked.length) throw errors[0];
        return { hits: withoutTwins(bySource), skipped: ORDER.filter((s) => skipped.includes(s)) };
    }

    /** Every source the ids name, composed per field by the ranking; failed sources are named in `failed`. */
    async details(ids: ComicIds): Promise<LookupResult<ComicAnswer>> {
        const asked: Asked[] = await Promise.all([
            ...(ids.malId ? [this.labelled("tenrai", this.tenraiDetails(ids.malId))] : []),
            ...(ids.comicVineId ? [this.labelled("comicvine", this.comicVineDetails(ids.comicVineId))] : []),
            ...(ids.wikidataId ? [this.labelled("wikidata", this.wikidataDetails(ids.wikidataId))] : []),
        ]);
        const bySource: Partial<Record<ComicSource, ComicDetails>> = {};
        for (const [source, r] of asked) if (r.status === "found") bySource[source] = r.value;
        if (Object.keys(bySource).length > 0) {
            const failed = asked.flatMap(([source, r]) => (r.status === "failed" ? [source] : []));
            return found({ ...composeComic(bySource), failed });
        }
        if (asked.some(([, r]) => r.status === "failed")) return FAILED;
        return asked.length === 0 || asked.some(([, r]) => r.status === "notfound") ? NOT_FOUND : NO_KEY;
    }

    /** The title a pasted link points at, from its own source. */
    async resolveLink(link: ComicLink): Promise<ComicLinkResult> {
        switch (link.source) {
            case "mal":
                return this.tenraiDetails(link.id);
            case "anilist": {
                const malId = await attempt(() => anilistMangaToMal(this.http, link.id), lookupOfError);
                if (malId.status === "notfound") return { status: "nomal" };
                return malId.status === "found" ? this.tenraiDetails(malId.value) : malId;
            }
            case "comicvine":
                return this.comicVineDetails(link.id);
            case "wikidata":
                return this.wikidataDetails(link.id);
        }
    }

    /** The settings' test of the Comic Vine key. */
    async ping(): Promise<ComicPing> {
        const key = this.comicVineKey();
        if (!key) return "nokey";
        return this.pace.comicVine(() => pingComicVine(this.http, key));
    }

    private comicVineKey(): string {
        return this.keys().comicVine.trim();
    }

    private tenraiEndpoint() {
        return resolveTenraiEndpoint(this.endpoint(), this.keys().tenrai.trim());
    }

    private searcher(source: ComicSource): Searcher {
        const { http } = this;
        if (source === "tenrai") return (q) => this.pace.tenrai(() => searchTenraiManga(http, this.tenraiEndpoint(), q));
        if (source === "comicvine") {
            const key = this.comicVineKey();
            return key ? (q) => this.pace.comicVine(() => searchComicVine(http, key, q)) : null;
        }
        // a busy Wikidata would hold the search for its Retry-After: it is skipped instead
        return wikidataBusy(this.http) ? null : (q, live) => searchWikidata(this.http, q, { queue: this.pace.wikidata, live });
    }

    private async labelled(source: ComicSource, result: Promise<LookupResult<ComicDetails>>): Promise<Asked> {
        return [source, await result];
    }

    private tenraiDetails(malId: number): Promise<LookupResult<ComicDetails>> {
        return attempt(() => this.pace.tenrai(() => tenraiMangaDetails(this.http, this.tenraiEndpoint(), malId)), lookupOfError);
    }

    private async comicVineDetails(id: number): Promise<LookupResult<ComicDetails>> {
        const key = this.comicVineKey();
        if (!key) return NO_KEY;
        return attempt(() => this.pace.comicVine(() => comicVineDetails(this.http, key, id)), lookupOfError);
    }

    private async wikidataDetails(qid: string): Promise<LookupResult<ComicDetails>> {
        if (wikidataBusy(this.http)) return FAILED;
        return attempt(() => wikidataDetails(this.http, qid, { queue: this.pace.wikidata }), lookupOfError);
    }
}
