import { describe, expect, it } from "vitest";
import type { ComicHit } from "../../../shared/api/comicTypes";
import { comicInLibrary } from "./library";
import { fakeComic } from "./entryFakes";
import { hitDraft } from "./hitDraft";
import { emptyComicSourceData } from "./sourceData";
import { DEFAULT_KIND_MAP } from "./sourceKind";

const HIT: ComicHit = { source: "tenrai", malId: 3, comicVineId: 0, wikidataId: "", title: "Vagabond", authors: ["Inoue"], year: "1998", coverUrl: "https://c/hit.jpg", kind: "Manga" };

describe("hitDraft", () => {
    it("takes title and ids from the hit and the rest from the answer, in chapter mode", () => {
        const data = { ...emptyComicSourceData(), author: ["Takehiko Inoue"], kind: "Manhwa" as const, coverUrl: "https://c/src.jpg", totalChapters: 327, url: "https://myanimelist.net/manga/3", releaseDate: "1998-09-03" };
        expect(hitDraft(HIT, data, DEFAULT_KIND_MAP)).toMatchObject({
            name: "Vagabond", malId: 3, author: ["Takehiko Inoue"], category: ["Manhwa"], cover: "https://c/src.jpg", totalChapters: 327,
            url: "https://myanimelist.net/manga/3", releaseDate: "1998-09-03", mode: "chapters", status: "Plan to read",
        });
    });

    it("falls back to the hit without an answer, and to the hit's kind when the answer has none", () => {
        expect(hitDraft(HIT, null, { ...DEFAULT_KIND_MAP, Manga: "" })).toMatchObject({ author: ["Inoue"], category: [], cover: "https://c/hit.jpg", totalChapters: 0, url: "" });
        expect(hitDraft(HIT, emptyComicSourceData(), DEFAULT_KIND_MAP)).toMatchObject({ author: ["Inoue"], category: ["Manga"], cover: "https://c/hit.jpg" });
    });
});

describe("comicInLibrary", () => {
    it("matches by any source id, else by the exact normalised title", () => {
        expect(comicInLibrary([fakeComic({ name: "X", malId: 3 })], HIT)).toBe(true);
        expect(comicInLibrary([fakeComic({ name: "X", url: "https://myanimelist.net/manga/3" })], HIT)).toBe(true);
        expect(comicInLibrary([fakeComic({ name: "vagabond!" })], HIT)).toBe(true);
        expect(comicInLibrary([fakeComic({ name: "Vagabond 2", malId: 4 })], HIT)).toBe(false);
    });
});
