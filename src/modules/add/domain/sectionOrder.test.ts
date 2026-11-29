import { describe, expect, it } from "vitest";
import { orderKinds } from "./sectionOrder";

describe("orderKinds", () => {
    it("puts anime first, then series, then movies, whatever the order offered", () => {
        expect(orderKinds(["movie", "anime", "series"])).toEqual(["anime", "series", "movie"]);
    });

    it("keeps only the kinds offered, each once", () => {
        expect(orderKinds(["movie", "movie", "anime"])).toEqual(["anime", "movie"]);
        expect(orderKinds([])).toEqual([]);
    });

    it("puts comics after the movies", () => {
        expect(orderKinds(["comic", "movie", "anime"])).toEqual(["anime", "movie", "comic"]);
    });

    it("puts books last", () => {
        expect(orderKinds(["book", "comic", "anime"])).toEqual(["anime", "comic", "book"]);
    });

    it("puts the kind asked for first and keeps the order of the rest", () => {
        expect(orderKinds(["movie", "comic", "anime", "series"], "comic")).toEqual(["comic", "anime", "series", "movie"]);
        expect(orderKinds(["anime", "series"], "series")).toEqual(["series", "anime"]);
    });

    it("ignores a first kind that is not offered", () => {
        expect(orderKinds(["anime", "series"], "comic")).toEqual(["anime", "series"]);
    });
});
