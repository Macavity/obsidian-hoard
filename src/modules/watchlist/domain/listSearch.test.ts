import { describe, expect, it } from "vitest";
import { searchItems } from "../../../shared/listing/search";
import { movie } from "./entryFakes";
import { creditQuery, searchFields } from "./listSearch";
import type { WatchEntry } from "./model";

const entries = [
    movie({ id: "a", name: "Heat", releaseDate: "1995-12-15", rating: 4.5, director: ["Michael Mann"], cast: ["Al Pacino"], studio: ["Warner"] }),
    movie({ id: "b", name: "Collateral", releaseDate: "2004-08-06", director: ["Michael Mann"], cast: ["Tom Cruise"] }),
    movie({ id: "c", name: "Dune", releaseDate: "", rating: 3, director: ["Denis Villeneuve"], studio: ["Legendary"] }),
];
const credits = (e: WatchEntry) => ({ director: e.director, cast: e.cast, studio: e.studio });
const search = (query: string) => [...(searchItems(entries, { id: (e) => e.id, fields: searchFields(credits) }, query) ?? [])].sort();

describe("searchFields", () => {
    it("names the six fields with their weights and aliases", () => {
        const fields = searchFields(credits);
        expect(fields.map((f) => [f.name, f.weight, f.aliases ?? []])).toEqual([
            ["title", 0.6, []],
            ["director", 0.2, ["dir"]],
            ["studio", 0.1, []],
            ["cast", 0.1, ["actor"]],
            ["platform", 0.1, []],
            ["year", 0.05, []],
            ["rating", undefined, []],
        ]);
    });
    it("searches title, credits from the given function, year and rating", () => {
        expect(search("heat")).toEqual(["a"]);
        expect(search('dir:"Michael Mann"')).toEqual(["a", "b"]);
        expect(search("actor:cruise")).toEqual(["b"]);
        expect(search("studio:legendary")).toEqual(["c"]);
        expect(search("year:>2000")).toEqual(["b"]);
        expect(search("1995")).toEqual(["a"]);
        expect(search("rating:>=3")).toEqual(["a", "c"]);
    });
    it("searches the platform", () => {
        const found = searchItems([movie({ id: "n", platform: ["Netflix"] }), movie({ id: "o" })], { id: (e) => e.id, fields: searchFields(credits) }, "platform:netflix");
        expect([...(found ?? [])]).toEqual(["n"]);
    });
    it("reads an unrated entry as no rating and an undated one as no year", () => {
        const fields = searchFields(credits);
        const rating = fields.find((f) => f.name === "rating");
        const year = fields.find((f) => f.name === "year");
        expect(rating?.number?.(movie({ rating: 0 }))).toBeNull();
        expect(year?.number?.(movie({ releaseDate: "" }))).toBeNull();
        expect(year?.text?.(movie({ releaseDate: "" }))).toEqual([]);
    });
});

describe("creditQuery", () => {
    it("quotes the name behind the field and drops quotes inside it", () => {
        expect(creditQuery("director", "Michael Mann")).toBe('director:"Michael Mann"');
        expect(creditQuery("cast", 'Dwayne "The Rock" Johnson')).toBe('cast:"Dwayne The Rock Johnson"');
        expect(creditQuery("studio", "A24")).toBe('studio:"A24"');
    });
});
