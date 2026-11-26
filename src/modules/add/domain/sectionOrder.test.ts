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
});
