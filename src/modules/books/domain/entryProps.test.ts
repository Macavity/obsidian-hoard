import { describe, expect, it } from "vitest";
import { fakeBook } from "./entryFakes";
import { bookFromProps, bookToProps } from "./entryProps";

describe("bookToProps / bookFromProps", () => {
    it("round-trips every field", () => {
        const e = fakeBook({
            name: "Dune",
            status: "Reading",
            rating: 4.5,
            favorite: true,
            dateFavorited: "2026-01-01T00:00:00.000Z",
            dateStarted: "2025-01-01",
            dateFinished: "2025-02-01",
            dateAdded: "2024-12-01T00:00:00.000Z",
            dateModified: "2025-02-01T00:00:00.000Z",
            lastRead: "2025-02-01T00:00:00.000Z",
            releaseDate: "1965-08-01",
            cover: "https://x/c.jpg",
            url: "https://x",
            category: ["Sci-Fi"],
            platform: ["Kindle", "Paperback"],
            author: ["Frank Herbert"],
            isbn: "9783453317179",
            openLibraryId: "OL893415W",
            pagesRead: 40,
            totalPages: 612,
            history: [{ at: "2026-11-29 19:04", action: "rating", detail: "8" }],
        });
        expect(bookFromProps(e.id, bookToProps(e))).toEqual(e);
    });

    it("always writes the page counters and dates, empty dates as null", () => {
        const props = bookToProps(fakeBook());
        expect(props).toMatchObject({ "Pages Read": 0, "Total Pages": 0, "Date Started": null, "Date Finished": null });
        for (const k of ["Type", "Runtime", "Priority", "Progress"]) expect(props).not.toHaveProperty(k);
    });

    it("writes optional fields only with a value", () => {
        const props = bookToProps(fakeBook());
        for (const k of ["Favorite", "Date Favorited", "Last Read", "Release Date", "Cover", "URL", "Category", "Platform", "Author", "ISBN", "Open Library ID", "History"]) {
            expect(props).not.toHaveProperty(k);
        }
        expect(bookToProps(fakeBook({ favorite: true }))).toMatchObject({ Favorite: true });
        expect(bookToProps(fakeBook({ favorite: true }))).not.toHaveProperty("Date Favorited");
    });

    it("keeps History last", () => {
        const keys = Object.keys(bookToProps(fakeBook({ isbn: "1", history: [{ at: "2026-11-29 19:04", action: "rating", detail: "8" }] })));
        expect(keys.at(-1)).toBe("History");
    });

    it("reads an ISBN without hyphens and spaces, also when written as a number", () => {
        expect(bookFromProps("Books/X", { ISBN: "978-3-453-31717-9" }).isbn).toBe("9783453317179");
        expect(bookFromProps("Books/X", { ISBN: "978 3 453 31717 9" }).isbn).toBe("9783453317179");
        expect(bookFromProps("Books/X", { ISBN: 9783453317179 }).isbn).toBe("9783453317179");
        expect(bookFromProps("Books/X", { ISBN: "080442957x" }).isbn).toBe("080442957X");
        expect(bookFromProps("Books/X", { ISBN: 441013597 }).isbn).toBe("0441013597");
        expect(bookFromProps("Books/X", { ISBN: "441013597" }).isbn).toBe("441013597");
        expect(bookFromProps("Books/X", { ISBN: 712345 }).isbn).toBe("0000712345");
    });

    it("reads counters like the comics: whole numbers from 0, anything else is 0", () => {
        expect(bookFromProps("Books/X", { "Pages Read": 12, "Total Pages": 2.5 })).toMatchObject({ pagesRead: 12, totalPages: 0 });
        expect(bookFromProps("Books/X", { "Pages Read": "12", "Total Pages": -3 })).toMatchObject({ pagesRead: 0, totalPages: 0 });
    });

    it("costs only its own field when a value is unreadable", () => {
        expect(bookFromProps("Books/X", { Name: "X", Rating: "abc", "Pages Read": 4, Status: "Weird" })).toMatchObject({ rating: 0, pagesRead: 4, status: "Weird" });
    });

    it("falls back to the file name and Plan to read, and never throws", () => {
        for (const bad of [null, undefined, 5, "x", []]) {
            expect(bookFromProps("Books/Solo", bad)).toMatchObject({ name: "Solo", status: "Plan to read", author: [], isbn: "", openLibraryId: "", pagesRead: 0 });
        }
    });

    it("reads Author as a list, dropping blanks", () => {
        expect(bookFromProps("Books/X", { Author: "Herbert" }).author).toEqual(["Herbert"]);
        expect(bookFromProps("Books/X", { Author: ["A", " ", 3, {}] }).author).toEqual(["A", "3"]);
    });

    it("reads History tolerantly", () => {
        const line = "2026-11-29 19:04 · rating · 8";
        const e = bookFromProps("Books/X", { History: [line, 5, "junk"] });
        expect(e.history).toEqual([{ at: "2026-11-29 19:04", action: "rating", detail: "8" }]);
        expect(bookToProps(e).History).toEqual([line]);
    });
});

describe("totals locked", () => {
    it("reads only true", () => {
        expect(bookFromProps("Books/Dune", { "Totals Locked": true }).totalsLocked).toBe(true);
        expect(bookFromProps("Books/Dune", { "Totals Locked": "yes" }).totalsLocked).toBe(false);
        expect(bookFromProps("Books/Dune", {}).totalsLocked).toBe(false);
    });

    it("writes it only when set", () => {
        expect(bookToProps(fakeBook({ totalsLocked: true }))["Totals Locked"]).toBe(true);
        expect(bookToProps(fakeBook())).not.toHaveProperty("Totals Locked");
    });
});
