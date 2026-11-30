import { describe, expect, it } from "vitest";
import { fakeBook } from "./entryFakes";
import { matchedBooks } from "./listSearch";

const entries = [
    fakeBook({ id: "d", name: "Dune", author: ["Frank Herbert"], totalPages: 612, rating: 4.5, releaseDate: "1965-08-01", category: ["Sci-Fi"], platform: ["Kindle"] }),
    fakeBook({ id: "h", name: "The Hobbit", author: ["J.R.R. Tolkien"], totalPages: 310, releaseDate: "1937-09-21", platform: ["Paper"] }),
    fakeBook({ id: "u", name: "Unknown Length", pagesRead: 300 }),
];
const authorOf = (e: { id: string; author: string[] }) => (e.id === "d" ? ["Herbert"] : e.author);
const search = (query: string) => [...(matchedBooks(entries, query, authorOf) ?? [])].sort();

describe("matchedBooks", () => {
    it("searches the author field and a page range", () => {
        const e = fakeBook({ id: "Books/D", name: "Dune", totalPages: 612 });
        expect(matchedBooks([e], 'author:"Herbert" pages:>500', () => ["Herbert"])?.has("Books/D")).toBe(true);
    });
    it("searches title, author, year, rating, pages, category and platform", () => {
        expect(search("hobbit")).toEqual(["h"]);
        expect(search("author:herbert")).toEqual(["d"]);
        expect(search("year:<1950")).toEqual(["h"]);
        expect(search("rating:>4")).toEqual(["d"]);
        expect(search("pages:>500")).toEqual(["d"]);
        expect(search("pages:>=310")).toEqual(["d", "h"]);
        expect(search("category:sci-fi")).toEqual(["d"]);
        expect(search("platform:kindle")).toEqual(["d"]);
    });
    it("is null without a query", () => {
        expect(matchedBooks(entries, "  ", authorOf)).toBeNull();
    });
});
