import { describe, expect, it } from "vitest";
import { sourceLinks } from "./sourceLinks";

describe("sourceLinks", () => {
    it("links each source id over https, in ranking order", () => {
        expect(sourceLinks({ malId: 2, comicVineId: 4008, wikidataId: "Q1" })).toEqual([
            { source: "tenrai", name: "MyAnimeList", url: "https://myanimelist.net/manga/2" },
            { source: "comicvine", name: "Comic Vine", url: "https://comicvine.gamespot.com/volume/4050-4008/" },
            { source: "wikidata", name: "Wikidata", url: "https://www.wikidata.org/wiki/Q1" },
        ]);
    });

    it("has no link for a missing id or a Wikidata id that is none", () => {
        expect(sourceLinks({ malId: 0, comicVineId: 0, wikidataId: "" })).toEqual([]);
        expect(sourceLinks({ malId: 0, comicVineId: 0, wikidataId: "Q1/../x" })).toEqual([]);
    });
});
