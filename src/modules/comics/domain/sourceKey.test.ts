import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { comicIdsOf, comicSourceKeys } from "./sourceKey";

describe("comicIdsOf", () => {
    it("takes the id properties first", () => {
        const e = fakeComic({ malId: 1, comicVineId: 2, wikidataId: "Q3", url: "https://myanimelist.net/manga/9" });
        expect(comicIdsOf(e)).toEqual({ malId: 1, comicVineId: 2, wikidataId: "Q3" });
    });

    it("derives a missing id from the link", () => {
        expect(comicIdsOf(fakeComic({ url: "https://myanimelist.net/manga/121496/Solo_Leveling" }))).toEqual({ malId: 121496, comicVineId: 0, wikidataId: "" });
        expect(comicIdsOf(fakeComic({ url: "https://comicvine.gamespot.com/saga/4050-46568/" }))).toEqual({ malId: 0, comicVineId: 46568, wikidataId: "" });
        expect(comicIdsOf(fakeComic({ malId: 5, url: "https://www.wikidata.org/wiki/Q3505810" }))).toEqual({ malId: 5, comicVineId: 0, wikidataId: "Q3505810" });
    });

    it("finds nothing in an anime, AniList or plain link", () => {
        const none = { malId: 0, comicVineId: 0, wikidataId: "" };
        expect(comicIdsOf(fakeComic({ url: "https://myanimelist.net/anime/1" }))).toEqual(none);
        expect(comicIdsOf(fakeComic({ url: "https://anilist.co/manga/105398" }))).toEqual(none);
        expect(comicIdsOf(fakeComic({ url: "" }))).toEqual(none);
    });
});

describe("comicSourceKeys", () => {
    it("never reuses the anime key space", () => {
        expect(comicSourceKeys({ malId: 121496, comicVineId: 0, wikidataId: "" })).toEqual(["mal-manga:121496"]);
    });

    it("lists one key per id in ranking order, none without ids", () => {
        expect(comicSourceKeys({ malId: 1, comicVineId: 2, wikidataId: "Q3" })).toEqual(["mal-manga:1", "comicvine:2", "wikidata:Q3"]);
        expect(comicSourceKeys({ malId: 0, comicVineId: 0, wikidataId: "" })).toEqual([]);
    });
});
