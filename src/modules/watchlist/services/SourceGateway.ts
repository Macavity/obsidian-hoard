import { malIdOfAniList } from "../../../shared/api/anilistLink";
import { ApiError, lookupOfError } from "../../../shared/api/apiError";
import { cinemetaDetails, searchCinemeta } from "../../../shared/api/cinemetaApi";
import { createThrottle, type Http } from "../../../shared/api/http";
import { attempt, firstFound, found, NO_KEY, NOT_FOUND, type LookupResult, type LookupSource } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import { omdbDetails, searchOmdb } from "../../../shared/api/omdbApi";
import { resolveTenraiEndpoint, searchTenrai, TENRAI_GAP_MS, tenraiDetails } from "../../../shared/api/tenraiApi";
import { searchTmdb, tmdbCollection, tmdbCollectionOf, tmdbDetails, tmdbFindByImdb, type TmdbCollection } from "../../../shared/api/tmdbApi";
import { chainSeasons, isRoot, MAX_CHAIN, nextLink } from "../domain/animeChain";
import { compose, SEARCH_ORDER, type SourceName } from "../domain/ranking";
import type { SourceIds } from "../domain/sourceKey";
import type { TitleLink } from "../domain/titleLink";

type FilmKind = "movie" | "series";
/** A source and what it answered; null when it was not asked. */
type Asked = readonly [SourceName, LookupResult<MediaDetails> | null];

const hasSeasons = (r: LookupResult<MediaDetails> | null): boolean => r?.status === "found" && r.value.seasons.length > 0;

/** The three keys, read on every request so a changed key counts at once. Never logged, never put into an error. */
export type SourceKeys = () => { tmdb: string; omdb: string; tenrai: string };

/**
 * The one door to the title sources. Applies the fixed ranking (docs/data-sources.md): a source without a key does not
 * count, a source that fails is skipped for this request and the next one delivers.
 */
export class SourceGateway {
    /**
     * @param endpoint the Tenrai endpoint setting; '' = default
     * @param throttle spaces Tenrai requests; tests pass one that does not wait
     */
    constructor(
        private readonly http: Http,
        private readonly keys: SourceKeys,
        private readonly endpoint: () => string,
        private readonly throttle: ReturnType<typeof createThrottle> = createThrottle(TENRAI_GAP_MS),
    ) {}

    hasKey(source: "tmdb" | "omdb"): boolean {
        return this.key(source) !== "";
    }

    /** Hits of the first source in the ranking that answers; failed sources are named in `skipped`. Throws the last error when all fail. */
    async search(kind: MediaKind, query: string): Promise<{ hits: MediaHit[]; skipped: SourceName[] }> {
        const skipped: SourceName[] = [];
        let lastError: ApiError | undefined;
        for (const source of SEARCH_ORDER) {
            const run = this.searcher(source, kind);
            if (!run) continue;
            try {
                return { hits: await run(query), skipped };
            } catch (err) {
                skipped.push(source);
                lastError = err instanceof ApiError ? err : new ApiError(source, "network", `${source} request failed`);
            }
        }
        if (lastError) throw lastError;
        return { hits: [], skipped };
    }

    /**
     * Every available source for the ids, composed by the ranking. A source without the id it needs is not asked.
     * Sources that failed while another answered are named in the record's `failed`. OMDb, which needs a request per
     * season, is asked for seasons only when neither TMDB nor Cinemeta has them.
     */
    async details(kind: MediaKind, ids: SourceIds): Promise<LookupResult<MediaDetails>> {
        if (kind === "anime") return ids.malId ? this.anime(ids.malId) : this.composed([]);
        const lead = await this.tmdbDetails(kind, ids);
        const imdbId = ids.imdbId || (lead?.status === "found" ? lead.value.imdbId : "");
        const cinemeta = this.cinemetaDetails(kind, imdbId);
        const needSeasons = async (): Promise<boolean> => !hasSeasons(lead) && !hasSeasons(await cinemeta);
        const omdb = await this.omdbDetails(imdbId, needSeasons);
        return this.composed([["tmdb", lead], ["cinemeta", await cinemeta], ["omdb", omdb]]);
    }

    /** The title a pasted link points at. */
    async resolveLink(link: TitleLink): Promise<LookupResult<MediaDetails>> {
        switch (link.kind) {
            case "tmdb":
                if (!this.hasKey("tmdb")) return NO_KEY;
                return this.details(link.media, { imdbId: "", tmdbId: link.tmdbId, malId: 0 });
            case "mal":
                return this.details("anime", { imdbId: "", tmdbId: 0, malId: link.malId });
            case "anilist":
                return this.resolveAniList(link.anilistId);
            case "imdb":
                return this.resolveImdb(link.imdbId);
        }
    }

    /** The TMDB collection of a movie with at least two parts; `ids.tmdbId` must be a movie id. */
    async collection(ids: SourceIds): Promise<LookupResult<TmdbCollection>> {
        const key = this.key("tmdb");
        if (!key) return NO_KEY;
        const movie = await this.tmdbMovieId(key, ids);
        if (movie.status !== "found") return movie;
        const id = await attempt(() => tmdbCollectionOf(this.http, key, movie.value).then((n) => n || null), lookupOfError);
        if (id.status !== "found") return id;
        const result = await attempt(() => tmdbCollection(this.http, key, id.value), lookupOfError);
        return result.status === "found" && result.value.parts.length < 2 ? NOT_FOUND : result;
    }

    private key(source: "tmdb" | "omdb"): string {
        return this.keys()[source].trim();
    }

    private tenraiEndpoint() {
        return resolveTenraiEndpoint(this.endpoint(), this.keys().tenrai.trim());
    }

    /** The search call of a source for this kind; null when the source does not serve the kind or lacks its key. */
    private searcher(source: SourceName, kind: MediaKind): ((query: string) => Promise<MediaHit[]>) | null {
        const { http } = this;
        if (source === "tenrai") return kind === "anime" ? (q) => this.throttle(() => searchTenrai(http, this.tenraiEndpoint(), q)) : null;
        if (kind === "anime") return null;
        if (source === "cinemeta") return (q) => searchCinemeta(http, kind, q);
        const key = this.key(source);
        if (!key) return null;
        return source === "tmdb" ? (q) => searchTmdb(http, key, kind, q) : (q) => searchOmdb(http, key, kind, q);
    }

    private composed(asked: readonly Asked[]): Promise<LookupResult<MediaDetails>> {
        const results = asked.flatMap(([, r]) => r ?? []);
        const [lead, ...rest] = results.flatMap((r) => (r.status === "found" ? [r.value] : []));
        if (lead) {
            const failed = asked.flatMap(([source, r]) => (r?.status === "failed" ? [source] : []));
            return Promise.resolve(found(failed.length > 0 ? { ...compose([lead, ...rest]), failed } : compose([lead, ...rest])));
        }
        if (results.length === 0) return Promise.resolve(NOT_FOUND);
        return firstFound(results.map((r): LookupSource<MediaDetails> => () => Promise.resolve(r)));
    }

    /** An anime; a root entry (docs/data-sources.md) with the seasons of its whole sequel chain. */
    private async anime(malId: number): Promise<LookupResult<MediaDetails>> {
        const root = await this.tenrai(malId);
        if (root.status !== "found" || !isRoot(root.value.anime)) return this.composed([["tenrai", root]]);
        const { links, partial } = await this.chainAfter(root.value);
        const record = await this.composed([["tenrai", found({ ...root.value, seasons: chainSeasons(links) })]]);
        return partial && record.status === "found" ? found({ ...record.value, partialSeasons: true }) : record;
    }

    /** The links of the chain from `root` on, at most `MAX_CHAIN`; `partial` when a link failed. A miss or a loop ends it. */
    private async chainAfter(root: MediaDetails): Promise<{ links: MediaDetails[]; partial: boolean }> {
        const links = [root];
        const seen = new Set([root.malId]);
        for (let next = nextLink(root.anime); next && links.length < MAX_CHAIN && !seen.has(next.malId); ) {
            seen.add(next.malId);
            const link = await this.tenrai(next.malId);
            if (link.status === "failed") return { links, partial: true };
            if (link.status !== "found") break;
            links.push(link.value);
            next = nextLink(link.value.anime);
        }
        return { links, partial: false };
    }

    private tenrai(malId: number): Promise<LookupResult<MediaDetails>> {
        return attempt(() => this.throttle(() => tenraiDetails(this.http, this.tenraiEndpoint(), malId)), lookupOfError);
    }

    /** null when neither id is there; nokey without a key. */
    private async tmdbDetails(kind: FilmKind, ids: SourceIds): Promise<LookupResult<MediaDetails> | null> {
        if (!ids.tmdbId && !ids.imdbId) return null;
        const key = this.key("tmdb");
        if (!key) return NO_KEY;
        const { http } = this;
        if (ids.tmdbId) return attempt(() => tmdbDetails(http, key, kind, ids.tmdbId), lookupOfError);
        return attempt(async () => {
            const hit = await tmdbFindByImdb(http, key, ids.imdbId);
            return hit && hit.kind === kind ? tmdbDetails(http, key, kind, hit.tmdbId) : null;
        }, lookupOfError);
    }

    private async cinemetaDetails(kind: FilmKind, imdbId: string): Promise<LookupResult<MediaDetails> | null> {
        return imdbId ? attempt(() => cinemetaDetails(this.http, kind, imdbId), lookupOfError) : null;
    }

    private async omdbDetails(imdbId: string, needSeasons: () => Promise<boolean>): Promise<LookupResult<MediaDetails> | null> {
        if (!imdbId) return null;
        const key = this.key("omdb");
        if (!key) return NO_KEY;
        return attempt(() => omdbDetails(this.http, key, imdbId, needSeasons), lookupOfError);
    }

    private async resolveAniList(anilistId: number): Promise<LookupResult<MediaDetails>> {
        const malId = await attempt(() => malIdOfAniList(this.http, anilistId).then((n) => n || null), lookupOfError);
        return malId.status === "found" ? this.details("anime", { imdbId: "", tmdbId: 0, malId: malId.value }) : malId;
    }

    /** An IMDb id names a film or a series; TMDB tells which with a key, else Cinemeta is asked for a series first. */
    private async resolveImdb(imdbId: string): Promise<LookupResult<MediaDetails>> {
        const kind = await firstFound<FilmKind>([
            () => this.kindByTmdb(imdbId),
            () => this.kindByCinemeta("series", imdbId),
            () => this.kindByCinemeta("movie", imdbId),
        ]);
        return kind.status === "found" ? this.details(kind.value, { imdbId, tmdbId: 0, malId: 0 }) : kind;
    }

    private async kindByTmdb(imdbId: string): Promise<LookupResult<FilmKind>> {
        const key = this.key("tmdb");
        if (!key) return NO_KEY;
        const hit = await attempt(() => tmdbFindByImdb(this.http, key, imdbId), lookupOfError);
        return hit.status === "found" ? found(hit.value.kind) : hit;
    }

    private async kindByCinemeta(kind: FilmKind, imdbId: string): Promise<LookupResult<FilmKind>> {
        const d = await attempt(() => cinemetaDetails(this.http, kind, imdbId), lookupOfError);
        return d.status === "found" ? found(kind) : d;
    }

    /** The TMDB id of a movie: given, or found through its IMDb id; a series has no collection. */
    private async tmdbMovieId(key: string, ids: SourceIds): Promise<LookupResult<number>> {
        if (ids.tmdbId) return found(ids.tmdbId);
        if (!ids.imdbId) return NOT_FOUND;
        const hit = await attempt(() => tmdbFindByImdb(this.http, key, ids.imdbId), lookupOfError);
        if (hit.status !== "found") return hit;
        return hit.value.kind === "movie" ? found(hit.value.tmdbId) : NOT_FOUND;
    }
}
