import { afterEach, describe, expect, it, vi } from "vitest";
import { anilistMangaToMal } from "../../../shared/api/anilistLink";
import { ApiError } from "../../../shared/api/apiError";
import type { ComicDetails, ComicHit, ComicSource } from "../../../shared/api/comicTypes";
import { comicVineDetails, pingComicVine, searchComicVine } from "../../../shared/api/comicVineApi";
import type { Http } from "../../../shared/api/http";
import { searchTenraiManga, tenraiMangaDetails } from "../../../shared/api/tenraiApi";
import { searchWikidata, wikidataBusy, wikidataDetails } from "../../../shared/api/wikidataApi";
import { ComicGateway, type ComicPacing } from "./ComicGateway";

vi.mock("../../../shared/api/tenraiApi", async (original) => ({ ...(await original<object>()), searchTenraiManga: vi.fn(), tenraiMangaDetails: vi.fn() }));
vi.mock("../../../shared/api/comicVineApi", () => ({ searchComicVine: vi.fn(), comicVineDetails: vi.fn(), pingComicVine: vi.fn() }));
vi.mock("../../../shared/api/wikidataApi", async (original) => ({
    ...(await original<object>()),
    searchWikidata: vi.fn(),
    wikidataDetails: vi.fn(),
    wikidataBusy: vi.fn(() => false),
}));
vi.mock("../../../shared/api/anilistLink", () => ({ anilistMangaToMal: vi.fn() }));

const now = <T>(task: () => Promise<T>): Promise<T> => task();
const PACE: ComicPacing = { tenrai: now, comicVine: now, wikidata: now };
const http: Http = () => Promise.reject(new Error("no request in this test"));

function hit(source: ComicSource, part: Partial<ComicHit> = {}): ComicHit {
    return { source, malId: 0, comicVineId: 0, wikidataId: "", title: "T", authors: [], year: "", coverUrl: "", kind: "", ...part };
}

function details(source: ComicSource, part: Partial<ComicDetails> = {}): ComicDetails {
    return { ...hit(source), url: "", releaseDate: "", totalChapters: 0, totalVolumes: 0, publisher: "", ...part };
}

type Answer<T> = T | ApiError;
const answer = <T,>(a: Answer<T> | undefined, empty: T): Promise<T> => (a instanceof ApiError ? Promise.reject(a) : Promise.resolve(a ?? empty));

function gateway(keys: { comicVine: string }, hits: Partial<Record<ComicSource, Answer<ComicHit[]>>> = {}): ComicGateway {
    vi.mocked(searchTenraiManga).mockImplementation(() => answer(hits.tenrai, []));
    vi.mocked(searchComicVine).mockImplementation(() => answer(hits.comicvine, []));
    vi.mocked(searchWikidata).mockImplementation(() => answer(hits.wikidata, []));
    return new ComicGateway(http, () => ({ comicVine: keys.comicVine, tenrai: "" }), () => "", PACE);
}

afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(wikidataBusy).mockReturnValue(false);
});

describe("ComicGateway.search", () => {
    it("searches without a Comic Vine key and names the missing source", async () => {
        const gw = gateway({ comicVine: "" }, { tenrai: [hit("tenrai", { malId: 1 })], wikidata: [hit("wikidata", { wikidataId: "Q1" })] });
        const res = await gw.search("saga");
        expect(res.hits.map((h) => h.source)).toEqual(["tenrai", "wikidata"]);
        expect(res.skipped).toEqual(["comicvine"]);
        expect(searchComicVine).not.toHaveBeenCalled();
    });

    it("drops a Wikidata hit that is the same Comic Vine volume", async () => {
        const gw = gateway({ comicVine: "k" }, { comicvine: [hit("comicvine", { comicVineId: 46568 })], wikidata: [hit("wikidata", { wikidataId: "Q1", comicVineId: 46568 })] });
        expect((await gw.search("saga")).hits.map((h) => h.source)).toEqual(["comicvine"]);
    });

    it("keeps the hits in the order Tenrai, Comic Vine, Wikidata and merges nothing else", async () => {
        const gw = gateway(
            { comicVine: "k" },
            {
                wikidata: [hit("wikidata", { wikidataId: "Q1", comicVineId: 7 }), hit("wikidata", { wikidataId: "Q2" })],
                comicvine: [hit("comicvine", { comicVineId: 2, title: "Saga" })],
                tenrai: [hit("tenrai", { malId: 1, title: "Saga" })],
            },
        );
        const res = await gw.search("saga");
        expect(res.hits.map((h) => `${h.source}:${h.wikidataId || h.malId || h.comicVineId}`)).toEqual(["tenrai:1", "comicvine:2", "wikidata:Q1", "wikidata:Q2"]);
        expect(res.skipped).toEqual([]);
    });

    it("a source that fails is skipped, the others answer", async () => {
        const gw = gateway({ comicVine: "k" }, { tenrai: new ApiError("tenrai", "network", "x"), comicvine: [hit("comicvine", { comicVineId: 2 })], wikidata: [] });
        expect(await gw.search("x")).toMatchObject({ hits: [{ source: "comicvine" }], skipped: ["tenrai"] });
    });

    it("throws when every asked source fails", async () => {
        const gw = gateway({ comicVine: "" }, { tenrai: new ApiError("tenrai", "server", "x"), wikidata: new ApiError("wikidata", "network", "y") });
        await expect(gw.search("x")).rejects.toMatchObject({ source: "tenrai" });
    });

    it("skips a busy Wikidata without asking it, and names one that turned busy", async () => {
        const gw = gateway({ comicVine: "" }, { tenrai: [hit("tenrai", { malId: 1 })] });
        vi.mocked(wikidataBusy).mockReturnValue(true);
        expect(await gw.search("x")).toMatchObject({ skipped: ["comicvine", "wikidata"] });
        expect(searchWikidata).not.toHaveBeenCalled();
        vi.mocked(wikidataBusy).mockReturnValueOnce(false).mockReturnValue(true);
        expect(await gw.search("x")).toMatchObject({ skipped: ["comicvine", "wikidata"] });
        expect(searchWikidata).toHaveBeenCalledTimes(1);
    });

    it("tells a superseded Wikidata search to stop asking", async () => {
        const gw = gateway({ comicVine: "" });
        await gw.search("first");
        const firstLive = vi.mocked(searchWikidata).mock.calls[0]?.[2]?.live;
        expect(firstLive?.()).toBe(true);
        await gw.search("second");
        expect(firstLive?.()).toBe(false);
        expect(vi.mocked(searchWikidata).mock.calls[1]?.[2]?.live?.()).toBe(true);
    });
});

describe("ComicGateway.details", () => {
    it("asks every source the ids name and composes per field by rank", async () => {
        vi.mocked(tenraiMangaDetails).mockResolvedValue(details("tenrai", { totalChapters: 100, coverUrl: "" }));
        vi.mocked(comicVineDetails).mockResolvedValue(details("comicvine", { coverUrl: "https://cv/x.jpg", publisher: "Image" }));
        vi.mocked(wikidataDetails).mockResolvedValue(details("wikidata", { authors: ["Vaughan"], publisher: "Other" }));
        const gw = gateway({ comicVine: "k" });
        const result = await gw.details({ malId: 1, comicVineId: 2, wikidataId: "Q3" });
        expect(result).toMatchObject({
            status: "found",
            value: { totalChapters: 100, coverUrl: "https://cv/x.jpg", publisher: "Image", author: ["Vaughan"], failed: [] },
        });
    });

    it("names a failed source while another answers, and does not ask Comic Vine without a key", async () => {
        vi.mocked(tenraiMangaDetails).mockRejectedValue(new ApiError("tenrai", "network", "x"));
        vi.mocked(wikidataDetails).mockResolvedValue(details("wikidata", { authors: ["A"] }));
        const gw = gateway({ comicVine: "" });
        const result = await gw.details({ malId: 1, comicVineId: 2, wikidataId: "Q3" });
        expect(result).toMatchObject({ status: "found", value: { author: ["A"], failed: ["tenrai"] } });
        expect(comicVineDetails).not.toHaveBeenCalled();
    });

    it("is not found without ids, failed when a source failed, nokey when only Comic Vine without a key was named", async () => {
        const gw = gateway({ comicVine: "" });
        expect(await gw.details({ malId: 0, comicVineId: 0, wikidataId: "" })).toEqual({ status: "notfound" });
        expect(await gw.details({ malId: 0, comicVineId: 5, wikidataId: "" })).toEqual({ status: "nokey" });
        vi.mocked(tenraiMangaDetails).mockRejectedValue(new ApiError("tenrai", "server", "x"));
        expect(await gw.details({ malId: 1, comicVineId: 0, wikidataId: "" })).toEqual({ status: "failed" });
        vi.mocked(wikidataBusy).mockReturnValue(true);
        expect(await gw.details({ malId: 0, comicVineId: 0, wikidataId: "Q1" })).toEqual({ status: "failed" });
        expect(wikidataDetails).not.toHaveBeenCalled();
    });
});

describe("ComicGateway.resolveLink", () => {
    it("resolves a MyAnimeList manga through Tenrai", async () => {
        vi.mocked(tenraiMangaDetails).mockResolvedValue(details("tenrai", { malId: 2 }));
        expect(await gateway({ comicVine: "" }).resolveLink({ source: "mal", id: 2 })).toMatchObject({ status: "found", value: { malId: 2 } });
        expect(vi.mocked(tenraiMangaDetails).mock.calls[0]?.[2]).toBe(2);
    });

    it("turns an AniList manga into its MyAnimeList id, and says when it has none", async () => {
        vi.mocked(anilistMangaToMal).mockResolvedValueOnce(30);
        vi.mocked(tenraiMangaDetails).mockResolvedValue(details("tenrai", { malId: 30 }));
        const gw = gateway({ comicVine: "" });
        expect(await gw.resolveLink({ source: "anilist", id: 9 })).toMatchObject({ status: "found", value: { malId: 30 } });
        vi.mocked(anilistMangaToMal).mockResolvedValueOnce(null);
        expect(await gw.resolveLink({ source: "anilist", id: 10 })).toEqual({ status: "nomal" });
        vi.mocked(anilistMangaToMal).mockRejectedValueOnce(new ApiError("anilist", "network", "x"));
        expect(await gw.resolveLink({ source: "anilist", id: 11 })).toEqual({ status: "failed" });
    });

    it("resolves a Comic Vine volume only with a key", async () => {
        vi.mocked(comicVineDetails).mockResolvedValue(details("comicvine", { comicVineId: 4 }));
        expect(await gateway({ comicVine: "" }).resolveLink({ source: "comicvine", id: 4 })).toEqual({ status: "nokey" });
        expect(await gateway({ comicVine: "k" }).resolveLink({ source: "comicvine", id: 4 })).toMatchObject({ status: "found", value: { comicVineId: 4 } });
    });

    it("resolves a Wikidata item, and is not found for an unknown one", async () => {
        vi.mocked(wikidataDetails).mockResolvedValueOnce(details("wikidata", { wikidataId: "Q5" })).mockResolvedValueOnce(null);
        const gw = gateway({ comicVine: "" });
        expect(await gw.resolveLink({ source: "wikidata", id: "Q5" })).toMatchObject({ status: "found", value: { wikidataId: "Q5" } });
        expect(await gw.resolveLink({ source: "wikidata", id: "Q6" })).toEqual({ status: "notfound" });
    });
});

describe("ComicGateway.ping and hasKey", () => {
    it("tests the Comic Vine key, and says when there is none", async () => {
        expect(await gateway({ comicVine: " " }).ping()).toBe("nokey");
        expect(gateway({ comicVine: "" }).hasKey()).toBe(false);
        vi.mocked(pingComicVine).mockResolvedValue("invalid");
        const gw = gateway({ comicVine: "k" });
        expect(gw.hasKey()).toBe(true);
        expect(await gw.ping()).toBe("invalid");
    });
});
