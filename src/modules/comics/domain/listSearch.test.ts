import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { matchedComics } from "./listSearch";

const entries = [
    fakeComic({ id: "s", name: "Solo Leveling", totalChapters: 200, rating: 4.5, releaseDate: "2018-03-04", category: ["Manhwa"], platform: ["Tapas"] }),
    fakeComic({ id: "o", name: "One Piece", author: ["Eiichiro Oda"], totalChapters: 1100, releaseDate: "1997-07-22" }),
    fakeComic({ id: "u", name: "Unknown Total", chaptersRead: 300 }),
];
const authorOf = (e: { id: string; author: string[] }) => (e.id === "s" ? ["Chugong"] : e.author);
const search = (query: string) => [...(matchedComics(entries, query, authorOf) ?? [])].sort();

describe("matchedComics", () => {
    it("searches the author field and a chapter range", () => {
        const e = fakeComic({ id: "Comics/S", name: "Solo", totalChapters: 200 });
        expect(matchedComics([e], 'author:"Chugong" chapters:>100', () => ["Chugong"])?.has("Comics/S")).toBe(true);
    });
    it("searches title, author, year, rating, chapters and category", () => {
        expect(search("piece")).toEqual(["o"]);
        expect(search("author:oda")).toEqual(["o"]);
        expect(search("year:<2000")).toEqual(["o"]);
        expect(search("rating:>4")).toEqual(["s"]);
        expect(search("chapters:>=200")).toEqual(["o", "s"]);
        expect(search("category:manhwa")).toEqual(["s"]);
        expect(search("platform:tapas")).toEqual(["s"]);
    });
    it("is null without a query", () => {
        expect(matchedComics(entries, "  ", authorOf)).toBeNull();
    });
});
