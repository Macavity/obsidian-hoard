import { describe, expect, it } from "vitest";
import type { BookHit } from "../../../shared/api/bookTypes";
import { fakeBook } from "./entryFakes";
import { bookInLibrary } from "./library";

const hit: BookHit = { openLibraryId: "OL276211W", title: "Der Schwarm", authors: [], year: "2004", coverUrl: "", isbns: ["9783596164530", "3462033743"], pages: 898 };

describe("bookInLibrary", () => {
    it("finds a book by an ISBN among the work's ISBNs", () => {
        expect(bookInLibrary([fakeBook({ isbn: "3462033743", name: "Anders" })], hit)).toBe(true);
        expect(bookInLibrary([fakeBook({ name: "Der Schwarm 2" })], hit)).toBe(false);
    });

    it("finds a book by work id (property or link) and by exact normalised title", () => {
        expect(bookInLibrary([fakeBook({ name: "x", openLibraryId: "OL276211W" })], hit)).toBe(true);
        expect(bookInLibrary([fakeBook({ name: "x", url: "https://openlibrary.org/works/OL276211W" })], hit)).toBe(true);
        expect(bookInLibrary([fakeBook({ name: "der  schwarm!" })], hit)).toBe(true);
    });

    it("does not match empty ISBNs, empty ids or empty titles", () => {
        const bare = { ...hit, openLibraryId: "", title: "", isbns: [""] };
        expect(bookInLibrary([fakeBook({ name: "", isbn: "" })], bare)).toBe(false);
    });
});
