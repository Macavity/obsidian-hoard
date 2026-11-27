import { describe, expect, it } from "vitest";
import type { ComicDetails } from "../../../shared/api/comicTypes";
import { composeComic } from "./ranking";
import { emptyComicSourceData } from "./sourceData";

function details(part: Partial<ComicDetails> = {}): ComicDetails {
    return {
        source: "tenrai", malId: 0, comicVineId: 0, wikidataId: "", title: "T", authors: [], year: "", coverUrl: "", kind: "",
        url: "", releaseDate: "", totalChapters: 0, totalVolumes: 0, publisher: "", ...part,
    };
}

describe("composeComic", () => {
    it("ranks per field: Tenrai, Comic Vine, Wikidata", () => {
        const data = composeComic({
            wikidata: details({ authors: ["W"], publisher: "WP", coverUrl: "https://w/c.jpg" }),
            comicvine: details({ authors: [], publisher: "CV", totalChapters: 12, coverUrl: "" }),
        });
        expect(data).toMatchObject({ author: ["W"], publisher: "CV", totalChapters: 12, coverUrl: "https://w/c.jpg" });
    });

    it("lets Tenrai win every field it fills", () => {
        const data = composeComic({
            comicvine: details({ authors: ["C"], kind: "Comic", totalChapters: 99, url: "https://cv" }),
            tenrai: details({ authors: ["T"], kind: "Manhwa", totalChapters: 200, totalVolumes: 14, url: "https://mal", releaseDate: "2018-03-04" }),
        });
        expect(data).toEqual({ ...emptyComicSourceData(), author: ["T"], kind: "Manhwa", totalChapters: 200, totalVolumes: 14, url: "https://mal", releaseDate: "2018-03-04" });
    });

    it("takes a single source as it is, and nothing from none", () => {
        expect(composeComic({ wikidata: details({ authors: ["W"], kind: "Comic strip", publisher: "P" }) }))
            .toEqual({ ...emptyComicSourceData(), author: ["W"], kind: "Comic strip", publisher: "P" });
        expect(composeComic({})).toEqual(emptyComicSourceData());
    });
});
