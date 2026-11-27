import { describe, expect, it } from "vitest";
import { parseComicLink } from "./comicLink";

describe("parseComicLink", () => {
    it.each([
        ["https://myanimelist.net/manga/121496/Solo_Leveling", { source: "mal", id: 121496 }],
        ["https://anilist.co/manga/105398", { source: "anilist", id: 105398 }],
        ["https://comicvine.gamespot.com/saga/4050-46568/", { source: "comicvine", id: 46568 }],
        ["https://www.wikidata.org/wiki/Q3505810", { source: "wikidata", id: "Q3505810" }],
        ["  see https://www.wikidata.org/wiki/q42 ", { source: "wikidata", id: "Q42" }],
        ["https://myanimelist.net/anime/1", null],
        ["https://anilist.co/anime/1", null],
        ["https://comicvine.gamespot.com/batman-1/4000-1/", null],
        ["solo leveling", null],
    ])("recognises %s", (text, link) => expect(parseComicLink(text)).toEqual(link));
});
