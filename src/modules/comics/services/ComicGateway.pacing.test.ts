import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Http, HttpRequest } from "../../../shared/api/http";
import { COMIC_VINE_GAP_MS, ComicGateway, comicPacing, WIKIDATA_GAP_MS } from "./ComicGateway";

/** Answers every source with a small valid body and notes when each request went out. */
function fakeHttp() {
    const sent: { url: string; at: number }[] = [];
    const http: Http = (req: HttpRequest) => {
        sent.push({ url: req.url, at: Date.now() });
        const body = (() => {
            if (req.url.includes("comicvine")) return { status_code: 1, results: [] };
            if (req.url.includes("list=search")) return { query: { search: [{ title: "Q1" }] } };
            if (req.url.includes("wbgetentities")) return { entities: { Q1: { labels: { en: { value: "Saga" } }, claims: {} } } };
            return { data: [] };
        })();
        return Promise.resolve({ status: 200, text: JSON.stringify(body) });
    };
    const at = (part: string): number[] => sent.filter((r) => r.url.includes(part)).map((r) => r.at);
    return { http, sent, at };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

const gaps = (times: readonly number[]): number[] => times.slice(1).map((t, i) => t - (times[i] ?? 0));

describe("ComicGateway pacing", () => {
    it("sends the Wikidata requests one at a time with the gap, across searches", async () => {
        const { http, at } = fakeHttp();
        const gw = new ComicGateway(http, () => ({ comicVine: "", tenrai: "" }), () => "", comicPacing());
        const first = gw.details({ malId: 0, comicVineId: 0, wikidataId: "Q1" });
        const second = gw.details({ malId: 0, comicVineId: 0, wikidataId: "Q1" });
        await vi.advanceTimersByTimeAsync(10 * WIKIDATA_GAP_MS);
        await Promise.all([first, second]);
        const times = at("wikidata.org");
        expect(times.length).toBeGreaterThanOrEqual(2);
        for (const gap of gaps(times)) expect(gap).toBeGreaterThanOrEqual(WIKIDATA_GAP_MS);
    });

    it("spaces the Comic Vine requests by a second", async () => {
        const { http, at } = fakeHttp();
        const gw = new ComicGateway(http, () => ({ comicVine: "k", tenrai: "" }), () => "", comicPacing());
        const searches = [gw.search("a"), gw.search("b"), gw.search("c")];
        await vi.advanceTimersByTimeAsync(5 * COMIC_VINE_GAP_MS);
        await Promise.all(searches);
        const times = at("comicvine");
        expect(times).toHaveLength(3);
        for (const gap of gaps(times)) expect(gap).toBeGreaterThanOrEqual(COMIC_VINE_GAP_MS);
    });

    it("stops a superseded search before its next Wikidata request", async () => {
        const { http, at } = fakeHttp();
        const gw = new ComicGateway(http, () => ({ comicVine: "", tenrai: "" }), () => "", comicPacing());
        const old = gw.search("old");
        await vi.advanceTimersByTimeAsync(0);
        const fresh = gw.search("new");
        await vi.advanceTimersByTimeAsync(10 * WIKIDATA_GAP_MS);
        await Promise.all([old, fresh]);
        // the old search sent its first request; the new one its two
        expect(at("list=search")).toHaveLength(2);
        expect(at("wbgetentities")).toHaveLength(1);
    });
});
