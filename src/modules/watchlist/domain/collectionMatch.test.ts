import { describe, expect, it } from "vitest";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { countMissing, matchCollection } from "./collectionMatch";
import { movie, series } from "./entryFakes";

type Part = TmdbCollection["parts"][number];

const part = (fields: Partial<Part>): Part => ({ tmdbId: 0, title: "", releaseDate: "", posterUrl: "", ...fields });

describe("matchCollection", () => {
    it("orders the parts oldest first, undated ones last by title", () => {
        const parts = [
            part({ tmdbId: 3, title: "Zeta", releaseDate: "" }),
            part({ tmdbId: 2, title: "Two", releaseDate: "2003-05-15" }),
            part({ tmdbId: 4, title: "Alpha", releaseDate: "" }),
            part({ tmdbId: 1, title: "One", releaseDate: "1999-03-31" }),
        ];
        expect(matchCollection(parts, []).map((p) => p.tmdbId)).toEqual([1, 2, 4, 3]);
    });

    it("finds a film by its TMDB id, also from its link", () => {
        const parts = [part({ tmdbId: 603, title: "The Matrix" }), part({ tmdbId: 604, title: "The Matrix Reloaded" })];
        const owned = [movie({ id: "Movie/M", name: "Something else", tmdbId: 603 }), movie({ id: "Movie/R", name: "R", url: "https://www.themoviedb.org/movie/604" })];
        expect(matchCollection(parts, owned).map((p) => p.ownedId)).toEqual(["Movie/M", "Movie/R"]);
    });

    it("finds a film by normalised title and year; a missing year is no mismatch", () => {
        const parts = [
            part({ tmdbId: 1, title: "Matrix: Reloaded", releaseDate: "2003-05-15" }),
            part({ tmdbId: 2, title: "Revolutions", releaseDate: "2003-11-05" }),
            part({ tmdbId: 3, title: "Resurrections", releaseDate: "" }),
        ];
        const owned = [
            movie({ id: "Movie/A", name: "matrix reloaded", releaseDate: "2003" }),
            movie({ id: "Movie/B", name: "Revolutions", releaseDate: "" }),
            movie({ id: "Movie/C", name: "Resurrections", releaseDate: "2021-12-22" }),
        ];
        expect(matchCollection(parts, owned).map((p) => p.ownedId)).toEqual(["Movie/A", "Movie/B", "Movie/C"]);
    });

    it("does not take a film of another year, another film's TMDB id or a series", () => {
        const parts = [part({ tmdbId: 1, title: "Dune", releaseDate: "2021-09-15" })];
        expect(matchCollection(parts, [movie({ name: "Dune", releaseDate: "1984-12-14" })])[0]?.ownedId).toBeNull();
        expect(matchCollection(parts, [movie({ name: "Dune", tmdbId: 841, releaseDate: "2021" })])[0]?.ownedId).toBeNull();
        expect(matchCollection(parts, [series([], { name: "Dune", tmdbId: 1 })])[0]?.ownedId).toBeNull();
    });

    it("keeps title, date and poster of the part", () => {
        const [p] = matchCollection([part({ tmdbId: 7, title: "T", releaseDate: "2001-01-01", posterUrl: "https://img/p.jpg" })], []);
        expect(p).toEqual({ tmdbId: 7, title: "T", releaseDate: "2001-01-01", posterUrl: "https://img/p.jpg", ownedId: null });
    });
});

describe("countMissing", () => {
    it("counts the parts not in the library", () => {
        const parts = matchCollection([part({ tmdbId: 1, title: "A" }), part({ tmdbId: 2, title: "B" }), part({ tmdbId: 3, title: "C" })], [movie({ name: "B" })]);
        expect(countMissing(parts)).toBe(2);
    });
});
