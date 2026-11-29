import { describe, expect, it } from "vitest";
import type { MediaHit } from "../../../shared/api/mediaTypes";
import { movie, series } from "./entryFakes";
import { isInLibrary } from "./library";

function hit(fields: Partial<MediaHit>): MediaHit {
    return { source: "tmdb", kind: "movie", imdbId: "", tmdbId: 0, malId: 0, title: "", releaseDate: "", posterUrl: "", ...fields };
}

describe("isInLibrary", () => {
    it("matches by IMDb id, also from the url", () => {
        const entries = [movie({ name: "Other", url: "https://www.imdb.com/title/tt0133093/" })];
        expect(isInLibrary(entries, hit({ imdbId: "tt0133093", title: "The Matrix" }))).toBe(true);
    });

    it("matches a TMDB id only within the same media", () => {
        expect(isInLibrary([movie({ name: "A", tmdbId: 5 })], hit({ tmdbId: 5, title: "B" }))).toBe(true);
        expect(isInLibrary([series([], { name: "A", tmdbId: 5 })], hit({ tmdbId: 5, title: "B" }))).toBe(false);
        expect(isInLibrary([series([], { name: "A", tmdbId: 5 })], hit({ kind: "series", tmdbId: 5, title: "B" }))).toBe(true);
    });

    it("counts the MAL id of a season of an anime note, not of another type", () => {
        const root = series([{ malId: 40496 }, { malId: 48417 }], { name: "Misfit", type: "Anime", malId: 40496 });
        expect(isInLibrary([root], hit({ kind: "anime", malId: 48417, title: "Misfit II" }))).toBe(true);
        const notAnime = series([{ malId: 48417 }], { name: "Other" });
        expect(isInLibrary([notAnime], hit({ kind: "anime", malId: 48417, title: "Misfit II" }))).toBe(false);
    });

    it("matches a MAL id", () => {
        const entries = [movie({ type: "Anime", name: "X", malId: 5114 })];
        expect(isInLibrary(entries, hit({ source: "tenrai", kind: "anime", malId: 5114, title: "Y" }))).toBe(true);
    });

    it("falls back to the normalised title", () => {
        const entries = [movie({ name: "Amélie: Le Fabuleux Destin" })];
        expect(isInLibrary(entries, hit({ title: "amelie - le fabuleux  destin!" }))).toBe(true);
        expect(isInLibrary(entries, hit({ title: "Amélie 2" }))).toBe(false);
    });

    it("never matches on an empty title or missing ids", () => {
        const entries = [movie({ name: "!!!" })];
        expect(isInLibrary(entries, hit({ title: "???" }))).toBe(false);
        expect(isInLibrary([], hit({ title: "Heat" }))).toBe(false);
    });
});
