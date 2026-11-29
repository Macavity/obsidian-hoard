import { describe, expect, it } from "vitest";
import type { BookHit } from "../../../shared/api/bookTypes";
import { hitDraft, withoutSourceAuthor } from "./hitDraft";
import { emptyBookSourceData } from "./sourceData";

const hit: BookHit = { openLibraryId: "OL1W", title: "Dune", authors: ["Frank Herbert"], year: "1965", coverUrl: "https://covers.openlibrary.org/b/id/2-L.jpg", isbns: ["a", "b"], pages: 412 };

describe("hitDraft", () => {
    it("takes the hit when the answer failed", () => {
        const d = hitDraft(hit, null);
        expect(d).toMatchObject({ name: "Dune", author: ["Frank Herbert"], cover: hit.coverUrl, totalPages: 412, isbn: "", openLibraryId: "OL1W", url: "" });
    });

    it("prefers the answer and sets the ISBN only when exactly one is known", () => {
        const data = { ...emptyBookSourceData(), authors: ["F. Herbert"], pages: 500, url: "https://openlibrary.org/works/OL1W", isbns: ["9780441013593"] };
        expect(hitDraft(hit, data)).toMatchObject({ author: ["F. Herbert"], totalPages: 500, url: data.url, isbn: "9780441013593" });
        expect(hitDraft({ ...hit, isbns: ["9780441013593"] }, null).isbn).toBe("9780441013593");
    });
});

describe("withoutSourceAuthor", () => {
    it("drops an unchanged source author and keeps an override", () => {
        const draft = hitDraft(hit, null);
        expect(withoutSourceAuthor(draft, null, hit).author).toEqual([]);
        expect(withoutSourceAuthor({ ...draft, author: ["Me"] }, null, hit).author).toEqual(["Me"]);
        expect(withoutSourceAuthor({ ...draft, author: [] }, null, { authors: [] }).author).toEqual([]);
    });
});
