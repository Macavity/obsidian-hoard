import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { shownAuthor } from "./shown";
import { emptyComicSourceData } from "./sourceData";

describe("shownAuthor", () => {
    const cached = { ...emptyComicSourceData(), author: ["Cache"] };

    it("shows the note's author first, else the cache's", () => {
        expect(shownAuthor(fakeComic({ author: ["Note"] }), cached)).toEqual(["Note"]);
        expect(shownAuthor(fakeComic(), cached)).toEqual(["Cache"]);
    });

    it("shows none without either", () => {
        expect(shownAuthor(fakeComic(), undefined)).toEqual([]);
        expect(shownAuthor(fakeComic())).toEqual([]);
    });
});
