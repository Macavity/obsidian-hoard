import { describe, expect, it } from "vitest";
import type { ComicHit } from "../../../shared/api/comicTypes";
import { comicInLibrary } from "./library";
import { fakeComic } from "./entryFakes";
import { hitDraft, withoutSourceAuthor } from "./hitDraft";
import { newComic } from "./newComic";
import { shownAuthor } from "./shown";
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

describe("withoutSourceAuthor", () => {
    const data = { ...emptyComicSourceData(), author: ["Takehiko Inoue", "Assistant"] };
    const NOW = new Date(2026, 10, 26);

    it("drops the author the form still holds from the source, so the note has none and the cache's shows", () => {
        const draft = hitDraft(HIT, data, DEFAULT_KIND_MAP);
        const note = newComic(withoutSourceAuthor(draft, data), NOW);
        expect(note.author).toEqual([]);
        expect(shownAuthor(note, data)).toEqual(["Takehiko Inoue", "Assistant"]);
    });

    it("compares without order and around spaces", () => {
        const draft = { ...hitDraft(HIT, data, DEFAULT_KIND_MAP), author: [" Assistant ", "Takehiko Inoue"] };
        expect(withoutSourceAuthor(draft, data).author).toEqual([]);
    });

    it("keeps an author the user changed, as the override", () => {
        const draft = { ...hitDraft(HIT, data, DEFAULT_KIND_MAP), author: ["Inoue T."] };
        const note = newComic(withoutSourceAuthor(draft, data), NOW);
        expect(note.author).toEqual(["Inoue T."]);
        expect(shownAuthor(note, data)).toEqual(["Inoue T."]);
    });

    it("keeps the authors of a draft without source data, and one the user emptied or added to", () => {
        const draft = hitDraft(HIT, null, DEFAULT_KIND_MAP);
        expect(withoutSourceAuthor(draft, null).author).toEqual(["Inoue"]);
        expect(withoutSourceAuthor(draft, emptyComicSourceData()).author).toEqual(["Inoue"]);
        expect(withoutSourceAuthor({ ...draft, author: [] }, data).author).toEqual([]);
        expect(withoutSourceAuthor({ ...draft, author: [...data.author, "Third"] }, data).author).toEqual([...data.author, "Third"]);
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
