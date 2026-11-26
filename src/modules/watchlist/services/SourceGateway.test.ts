import { describe, expect, it } from "vitest";
import { ApiError } from "../../../shared/api/apiError";
import { fakeHttp, type FakeResponse } from "../../../shared/api/fixtures/fakeHttp";
import cinemetaMovie from "../../../shared/api/fixtures/cinemeta-movie.json";
import cinemetaSearch from "../../../shared/api/fixtures/cinemeta-search.json";
import omdbMovie from "../../../shared/api/fixtures/omdb-movie.json";
import tenraiAnime from "../../../shared/api/fixtures/tenrai-anime.json";
import tenraiSearch from "../../../shared/api/fixtures/tenrai-search.json";
import tmdbCollection from "../../../shared/api/fixtures/tmdb-collection.json";
import tmdbFind from "../../../shared/api/fixtures/tmdb-find.json";
import tmdbMovie from "../../../shared/api/fixtures/tmdb-movie.json";
import tmdbSearchMovie from "../../../shared/api/fixtures/tmdb-search-movie.json";
import { SourceGateway } from "./SourceGateway";

const NO_KEYS = { tmdb: "", omdb: "", tenrai: "" };
const ALL_KEYS = { tmdb: "tmdb-secret", omdb: "omdb-secret", tenrai: "" };
const MATRIX = { imdbId: "tt0133093", tmdbId: 0, malId: 0 };

function make(routes: [string, FakeResponse][], keys = NO_KEYS, endpoint = "") {
    const http = fakeHttp(routes);
    let throttled = 0;
    const throttle = <T>(task: () => Promise<T>): Promise<T> => {
        throttled += 1;
        return task();
    };
    const gateway = new SourceGateway(http, () => keys, () => endpoint, throttle);
    const hosts = () => http.calls.map((c) => new URL(c.url).hostname);
    return { gateway, http, hosts, throttled: () => throttled };
}

const TMDB_MATRIX: [string, FakeResponse] = ["api.themoviedb.org/3/movie/603", { body: tmdbMovie }];
const CINEMETA_MATRIX: [string, FakeResponse] = ["/meta/movie/tt0133093.json", { body: cinemetaMovie }];
const OMDB_MATRIX: [string, FakeResponse] = ["omdbapi.com", { body: omdbMovie }];

describe("SourceGateway.search", () => {
    it("skips a failing source and names it", async () => {
        const { gateway } = make([["api.themoviedb.org", { status: 500 }], ["v3-cinemeta.strem.io", { body: cinemetaSearch }]], { ...NO_KEYS, tmdb: "k" });
        const { hits, skipped } = await gateway.search("movie", "matrix");
        expect(hits[0]?.source).toBe("cinemeta");
        expect(skipped).toEqual(["tmdb"]);
    });

    it("takes the first source that answers and asks only keyless sources without keys", async () => {
        const keyed = make([["api.themoviedb.org", { body: tmdbSearchMovie }]], ALL_KEYS);
        expect((await keyed.gateway.search("movie", "matrix")).hits[0]?.source).toBe("tmdb");
        expect(keyed.hosts()).toEqual(["api.themoviedb.org"]);

        const keyless = make([["v3-cinemeta.strem.io", { body: cinemetaSearch }]]);
        expect(await keyless.gateway.search("movie", "matrix")).toMatchObject({ skipped: [] });
        expect(keyless.hosts()).toEqual(["v3-cinemeta.strem.io"]);
    });

    it("searches anime on Tenrai through the throttle", async () => {
        const { gateway, throttled, hosts } = make([["/anime?", { body: tenraiSearch }]]);
        const { hits } = await gateway.search("anime", "bebop");
        expect(hits[0]).toMatchObject({ source: "tenrai", malId: 1 });
        expect(throttled()).toBe(1);
        expect(hosts()).toEqual(["api.tenrai.org"]);
    });

    it("throws the last error when every source fails, without a key in it", async () => {
        const { gateway } = make([["api.themoviedb.org", { status: 401 }], ["omdbapi.com", { status: 429 }], ["strem.io", { status: 503 }]], ALL_KEYS);
        const err: unknown = await gateway.search("series", "x").catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ApiError);
        expect(err).toMatchObject({ source: "omdb", reason: "rate-limited" });
        expect(JSON.stringify(err) + String(err)).not.toMatch(/secret/);
    });
});

describe("SourceGateway.details", () => {
    it("composes the fields in ranking order from every source", async () => {
        const { gateway, hosts } = make([TMDB_MATRIX, CINEMETA_MATRIX, OMDB_MATRIX], ALL_KEYS);
        const r = await gateway.details("movie", { ...MATRIX, tmdbId: 603 });
        expect(r.status).toBe("found");
        if (r.status !== "found") return;
        expect(r.value).toMatchObject({ source: "tmdb", tmdbId: 603, imdbId: "tt0133093", title: "The Matrix" });
        expect(r.value.ratings.map((x) => [x.kind, x.value])).toEqual([["imdb", 8.7], ["rt", 83]]);
        expect(r.value.studio.length).toBeGreaterThan(0);
        expect(new Set(hosts())).toEqual(new Set(["api.themoviedb.org", "v3-cinemeta.strem.io", "www.omdbapi.com"]));
    });

    it("finds the TMDB record of an IMDb id and asks the others with the IMDb id of a TMDB record", async () => {
        const byImdb = make([["/find/tt0133093", { body: { movie_results: [{ id: 603 }] } }], TMDB_MATRIX], { ...NO_KEYS, tmdb: "k" });
        expect(await byImdb.gateway.details("movie", MATRIX)).toMatchObject({ status: "found", value: { source: "tmdb" } });

        const byTmdb = make([TMDB_MATRIX, CINEMETA_MATRIX], { ...NO_KEYS, tmdb: "k" });
        await byTmdb.gateway.details("movie", { imdbId: "", tmdbId: 603, malId: 0 });
        expect(byTmdb.http.calls.some((c) => c.url.includes("/meta/movie/tt0133093.json"))).toBe(true);
    });

    it("keeps a network failure apart from a miss", async () => {
        const down = make([["strem.io", { status: 503 }]]);
        expect(await down.gateway.details("movie", MATRIX)).toEqual({ status: "failed" });
        const missing = make([]);
        expect(await missing.gateway.details("movie", MATRIX)).toEqual({ status: "notfound" });
    });

    it("lets a failing source fall through to the next one", async () => {
        const { gateway } = make([["api.themoviedb.org", { status: 500 }], CINEMETA_MATRIX], { ...NO_KEYS, tmdb: "k" });
        expect(await gateway.details("movie", MATRIX)).toMatchObject({ status: "found", value: { source: "cinemeta" } });
    });

    it("names the sources that failed beside one that answered, not the ones without a key", async () => {
        const { gateway } = make([["api.themoviedb.org", { status: 500 }], CINEMETA_MATRIX], { ...NO_KEYS, tmdb: "k" });
        expect(await gateway.details("movie", MATRIX)).toMatchObject({ status: "found", value: { failed: ["tmdb"] } });
        const whole = await make([CINEMETA_MATRIX]).gateway.details("movie", MATRIX);
        expect(whole.status === "found" && whole.value.failed).toBeUndefined();
    });

    it("asks OMDb for seasons only when no other source has them", async () => {
        const omdbSeries = { Response: "True", Type: "series", imdbID: "tt0903747", Title: "Breaking Bad", totalSeasons: "2" };
        const omdbSeason = { Response: "True", Episodes: [{ Released: "2008-01-20" }] };
        const cinemetaSeries = { meta: { id: "tt0903747", imdb_id: "tt0903747", type: "series", name: "Breaking Bad", year: "2008–2013", videos: [{ season: 1, episode: 1, released: "2008-01-20T00:00:00.000Z" }] } };
        const ids = { imdbId: "tt0903747", tmdbId: 0, malId: 0 };
        const keys = { ...NO_KEYS, omdb: "k" };
        const both = make([["Season=", { body: omdbSeason }], ["omdbapi.com", { body: omdbSeries }], ["/meta/series/tt0903747.json", { body: cinemetaSeries }]], keys);
        expect(await both.gateway.details("series", ids)).toMatchObject({ status: "found", value: { source: "cinemeta" } });
        expect(both.http.calls.filter((c) => c.url.includes("Season="))).toHaveLength(0);
        const alone = make([["Season=", { body: omdbSeason }], ["omdbapi.com", { body: omdbSeries }]], keys);
        const r = await alone.gateway.details("series", ids);
        expect(r.status === "found" && r.value.seasons.map((s) => s.number)).toEqual([1, 2]);
    });

    it("needs a key when only a keyed source knows the title, and an id at all", async () => {
        expect(await make([]).gateway.details("movie", { imdbId: "", tmdbId: 603, malId: 0 })).toEqual({ status: "nokey" });
        expect(await make([]).gateway.details("anime", { imdbId: "", tmdbId: 0, malId: 0 })).toEqual({ status: "notfound" });
    });

    it("reads anime from Tenrai through the throttle", async () => {
        const { gateway, throttled } = make([["/anime/1", { body: tenraiAnime }]]);
        expect(await gateway.details("anime", { imdbId: "", tmdbId: 0, malId: 1 })).toMatchObject({ status: "found", value: { source: "tenrai", malId: 1 } });
        expect(throttled()).toBe(1);
    });
});

describe("SourceGateway.resolveLink", () => {
    it("needs a TMDB key for a TMDB link", async () => {
        const { gateway, http } = make([]);
        expect(await gateway.resolveLink({ kind: "tmdb", media: "movie", tmdbId: 603 })).toEqual({ status: "nokey" });
        expect(http.calls).toEqual([]);
    });

    it("reads a TMDB link with a key", async () => {
        const { gateway } = make([TMDB_MATRIX], { ...NO_KEYS, tmdb: "k" });
        expect(await gateway.resolveLink({ kind: "tmdb", media: "movie", tmdbId: 603 })).toMatchObject({ status: "found", value: { tmdbId: 603 } });
    });

    it("turns an AniList link into a MAL id, or a miss without one", async () => {
        const mapped = make([["graphql.anilist.co", { body: { data: { Media: { idMal: 1 } } } }], ["/anime/1", { body: tenraiAnime }]]);
        expect(await mapped.gateway.resolveLink({ kind: "anilist", anilistId: 1 })).toMatchObject({ status: "found", value: { malId: 1 } });
        const unmapped = make([["graphql.anilist.co", { body: { data: { Media: { idMal: null } } } }]]);
        expect(await unmapped.gateway.resolveLink({ kind: "anilist", anilistId: 1 })).toEqual({ status: "notfound" });
        const down = make([["graphql.anilist.co", { status: 500 }]]);
        expect(await down.gateway.resolveLink({ kind: "anilist", anilistId: 1 })).toEqual({ status: "failed" });
    });

    it("reads a MAL link from Tenrai", async () => {
        const { gateway } = make([["/anime/1", { body: tenraiAnime }]]);
        expect(await gateway.resolveLink({ kind: "mal", malId: 1 })).toMatchObject({ status: "found", value: { kind: "anime" } });
    });

    it("tells film from series for an IMDb link: TMDB find with a key, else Cinemeta series before movie", async () => {
        const keyless = make([["/meta/series/", { status: 404 }], CINEMETA_MATRIX]);
        expect(await keyless.gateway.resolveLink({ kind: "imdb", imdbId: "tt0133093" })).toMatchObject({ status: "found", value: { kind: "movie" } });

        const keyed = make([["/find/tt0903747", { body: tmdbFind }], ["api.themoviedb.org/3/tv/1396", { status: 404 }]], { ...NO_KEYS, tmdb: "k" });
        expect(await keyed.gateway.resolveLink({ kind: "imdb", imdbId: "tt0903747" })).toEqual({ status: "notfound" });
        expect(keyed.http.calls.some((c) => c.url.includes("/tv/1396"))).toBe(true);
        expect(keyed.http.calls.some((c) => c.url.includes("/meta/series/tt0903747"))).toBe(true);
    });

    it("reports a failure when the kind of an IMDb link cannot be told", async () => {
        const { gateway } = make([["strem.io", { status: 503 }]]);
        expect(await gateway.resolveLink({ kind: "imdb", imdbId: "tt0133093" })).toEqual({ status: "failed" });
    });
});

describe("SourceGateway.collection", () => {
    it("needs a TMDB key", async () => {
        expect(await make([]).gateway.collection({ ...MATRIX, tmdbId: 603 })).toEqual({ status: "nokey" });
    });

    it("reads the collection of a movie", async () => {
        const { gateway } = make([TMDB_MATRIX, ["/collection/2344", { body: tmdbCollection }]], { ...NO_KEYS, tmdb: "k" });
        const r = await gateway.collection({ ...MATRIX, tmdbId: 603 });
        expect(r).toMatchObject({ status: "found", value: { id: 2344, name: "The Matrix Collection" } });
    });

    it("finds the movie of an IMDb id first", async () => {
        const { gateway } = make([["/find/", { body: { movie_results: [{ id: 603 }] } }], TMDB_MATRIX, ["/collection/2344", { body: tmdbCollection }]], { ...NO_KEYS, tmdb: "k" });
        expect(await gateway.collection(MATRIX)).toMatchObject({ status: "found" });
    });

    it("is a miss without a collection or with fewer than two parts", async () => {
        const none = make([["/movie/603", { body: { id: 603 } }]], { ...NO_KEYS, tmdb: "k" });
        expect(await none.gateway.collection({ ...MATRIX, tmdbId: 603 })).toEqual({ status: "notfound" });
        const single = make([TMDB_MATRIX, ["/collection/2344", { body: { ...tmdbCollection, parts: tmdbCollection.parts.slice(0, 1) } }]], { ...NO_KEYS, tmdb: "k" });
        expect(await single.gateway.collection({ ...MATRIX, tmdbId: 603 })).toEqual({ status: "notfound" });
        const series = make([["/find/", { body: tmdbFind }]], { ...NO_KEYS, tmdb: "k" });
        expect(await series.gateway.collection({ imdbId: "tt0903747", tmdbId: 0, malId: 0 })).toEqual({ status: "notfound" });
    });

    it("reports a failure, not a miss, when TMDB is down", async () => {
        const { gateway } = make([["api.themoviedb.org", { status: 503 }]], { ...NO_KEYS, tmdb: "k" });
        expect(await gateway.collection({ ...MATRIX, tmdbId: 603 })).toEqual({ status: "failed" });
    });
});

describe("SourceGateway.hasKey", () => {
    it("counts a key only when it is not blank", () => {
        const { gateway } = make([], { tmdb: "  ", omdb: "k", tenrai: "" });
        expect(gateway.hasKey("tmdb")).toBe(false);
        expect(gateway.hasKey("omdb")).toBe(true);
    });
});
