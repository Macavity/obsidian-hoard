import { describe, expect, it, vi } from "vitest";
import type { ComicDetails, ComicHit, ComicSource } from "../../../shared/api/comicTypes";
import { FAILED, found, NO_KEY, NOT_FOUND } from "../../../shared/api/lookup";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { composeComic } from "../domain/ranking";
import type { ComicLinkResult } from "../services/ComicGateway";
import { createComicsAddFinder } from "./comicsAddFinder";

function hit(source: ComicSource, part: Partial<ComicHit> = {}): ComicHit {
    return { source, malId: 0, comicVineId: 0, wikidataId: "", title: "Solo Leveling", authors: [], year: "", coverUrl: "", kind: "", ...part };
}

function details(source: ComicSource, part: Partial<ComicDetails> = {}): ComicDetails {
    return { ...hit(source), url: "", releaseDate: "", totalChapters: 0, totalVolumes: 0, publisher: "", ...part };
}

interface Mount {
    library?: ComicEntry[];
    hits?: ComicHit[];
    skipped?: ComicSource[];
    link?: ComicLinkResult;
}

function mountFinder(m: Mount = {}) {
    const library = m.library ?? [];
    const gateway = {
        search: vi.fn((_q: string) => Promise.resolve({ hits: m.hits ?? [], skipped: m.skipped ?? [] })),
        resolveLink: vi.fn(() => Promise.resolve(m.link ?? NOT_FOUND)),
    };
    return { finder: createComicsAddFinder({ entries: { list: () => library }, gateway }), gateway };
}

describe("createComicsAddFinder", () => {
    it("offers the kind comic", () => {
        expect(mountFinder().finder.kinds).toEqual(["comic"]);
    });

    it("marks a hit already in the library", async () => {
        const { finder } = mountFinder({ library: [fakeComic({ malId: 1 })], hits: [hit("tenrai", { malId: 1, kind: "Manhwa" })] });
        const { hits } = await finder.search("comic", "solo");
        expect(hits[0]?.inLibrary).toBe(true);
    });

    it("lists hits with author, year and source, knows a comic by title, and names a skipped source", async () => {
        const saga = hit("comicvine", { comicVineId: 2, title: "Saga", authors: ["Vaughan", "Staples", "Third"], year: "2012", coverUrl: "https://c/s.jpg" });
        const other = hit("wikidata", { wikidataId: "Q9", title: "Other" });
        const { finder } = mountFinder({ library: [fakeComic({ name: "Saga" })], hits: [saga, other], skipped: ["comicvine"] });
        const res = await finder.search("comic", "saga");
        expect(res.hits).toEqual([
            { kind: "comic", title: "Saga", meta: "Vaughan, Staples · 2012 · Comic Vine", thumbUrl: "https://c/s.jpg", inLibrary: true, payload: { hit: saga } },
            { kind: "comic", title: "Other", meta: "Wikidata", inLibrary: false, payload: { hit: other } },
        ]);
        expect(res.note).toBe("No results from Comic Vine; these come from the other sources.");
    });

    it("resolves a pasted link and says why when it cannot", async () => {
        const { finder } = mountFinder({ link: NOT_FOUND });
        expect(await finder.resolveUrl?.("https://myanimelist.net/manga/1")).toEqual({ message: "Nothing was found for this link." });
        expect(await finder.resolveUrl?.("solo leveling")).toBeNull();
    });

    it("names the reason of each link that cannot be resolved, and asks nothing for text that is no comic link", async () => {
        const reasons: [ComicLinkResult, RegExp][] = [
            [{ status: "nomal" }, /no MyAnimeList id/],
            [NO_KEY, /Comic Vine key/],
            [FAILED, /could not be looked up/],
        ];
        for (const [link, message] of reasons) {
            const result = await mountFinder({ link }).finder.resolveUrl?.("https://anilist.co/manga/5");
            expect(result && "message" in result ? result.message : "").toMatch(message);
        }
        const { finder, gateway } = mountFinder();
        expect(await finder.resolveUrl?.("https://myanimelist.net/anime/1")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });

    it("puts the resolved link's answer into the payload", async () => {
        const detail = details("comicvine", { comicVineId: 4, title: "Saga", totalChapters: 66, kind: "Comic" });
        const { finder } = mountFinder({ link: found(detail) });
        const resolved = await finder.resolveUrl?.("https://comicvine.gamespot.com/saga/4050-4/");
        if (!resolved || "message" in resolved) throw new Error("expected a hit");
        expect(resolved.title).toBe("Saga");
        expect(resolved.payload.hit).toBe(detail);
        expect(resolved.payload.data).toEqual(composeComic({ [detail.source]: detail }));
    });

    it("keeps nothing between searches: a hit carries its own payload", async () => {
        const gateway = {
            search: (q: string) => Promise.resolve({ hits: [hit("tenrai", { malId: 1, title: q })], skipped: [] }),
            resolveLink: () => Promise.resolve(NOT_FOUND),
        };
        const finder = createComicsAddFinder({ entries: { list: () => [] }, gateway });
        const first = (await finder.search("comic", "A")).hits[0];
        await finder.search("comic", "B");
        expect(first?.payload.hit.title).toBe("A");
    });
});
