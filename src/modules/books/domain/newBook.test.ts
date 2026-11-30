import { describe, expect, it } from "vitest";
import { blankDraft, type BookDraft, newBook } from "./newBook";

const NOW = new Date(2026, 10, 26, 10, 0);

const DRAFT: BookDraft = { ...blankDraft("Dune"), author: ["Frank Herbert"], category: ["Sci-Fi"], rating: 4, cover: "https://c", url: "https://u", dateStarted: "2026-11-01" };

describe("newBook", () => {
    it("starts as Plan to read with the id in Books/ and the stamps of now", () => {
        expect(newBook(blankDraft("Dune"), NOW)).toMatchObject({
            id: "Books/Dune",
            name: "Dune",
            status: "Plan to read",
            pagesRead: 0,
            totalPages: 0,
            favorite: false,
            history: [],
            dateAdded: NOW.toISOString(),
            dateModified: NOW.toISOString(),
        });
    });

    it("takes the fields of the draft", () => {
        expect(newBook({ ...DRAFT, isbn: "9783453317179", openLibraryId: "OL1W" }, NOW)).toMatchObject({
            author: ["Frank Herbert"], category: ["Sci-Fi"], rating: 4, cover: "https://c", url: "https://u", dateStarted: "2026-11-01", isbn: "9783453317179", openLibraryId: "OL1W",
        });
    });

    it("makes the id safe for a file name", () => {
        expect(newBook(blankDraft("Who: Me?"), NOW).id).toBe("Books/Who- Me-");
    });

    it("keeps pages read within a known total", () => {
        expect(newBook({ ...DRAFT, pagesRead: 900, totalPages: 600 }, NOW)).toMatchObject({ pagesRead: 600, totalPages: 600 });
        expect(newBook({ ...DRAFT, pagesRead: 30, totalPages: 0 }, NOW).pagesRead).toBe(30);
    });

    it("cuts pages read to a whole number from 0, like an edit", () => {
        expect(newBook({ ...DRAFT, pagesRead: -5, totalPages: 0 }, NOW).pagesRead).toBe(0);
        expect(newBook({ ...DRAFT, pagesRead: 12.7, totalPages: 600 }, NOW).pagesRead).toBe(12);
    });

    it("a future release date forces To be released on a new book", () => {
        expect(newBook({ ...DRAFT, status: "Reading", releaseDate: "2027-01-01" }, NOW)).toMatchObject({ status: "To be released", releaseDate: "2027-01-01" });
        expect(newBook({ ...DRAFT, status: "Reading", releaseDate: "2026-01-01" }, NOW).status).toBe("Reading");
    });
});

describe("newBook totals lock", () => {
    it("takes the lock of the draft", () => {
        expect(newBook({ ...blankDraft("Dune"), totalsLocked: true }, NOW).totalsLocked).toBe(true);
        expect(newBook(blankDraft("Dune"), NOW).totalsLocked).toBe(false);
    });
});
