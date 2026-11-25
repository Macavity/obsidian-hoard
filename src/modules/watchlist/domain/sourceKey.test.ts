import { describe, expect, it } from "vitest";
import { movie, series } from "./entryFakes";
import { idsOf, sourceKeyOf } from "./sourceKey";

describe("idsOf", () => {
    it("takes the properties first", () => {
        const e = movie({ imdbId: "tt1", tmdbId: 2, malId: 3, url: "https://www.imdb.com/title/tt9/" });
        expect(idsOf(e)).toEqual({ imdbId: "tt1", tmdbId: 2, malId: 3 });
    });

    it("derives a missing id from the url", () => {
        expect(idsOf(movie({ url: "https://www.imdb.com/title/tt0133093/" })).imdbId).toBe("tt0133093");
        expect(idsOf(movie({ url: "https://www.themoviedb.org/movie/603" })).tmdbId).toBe(603);
        expect(idsOf(movie({ type: "Anime", url: "https://myanimelist.net/anime/5114" })).malId).toBe(5114);
    });

    it("finds nothing in an unknown or AniList url", () => {
        expect(idsOf(movie({ url: "https://anilist.co/anime/5114" }))).toEqual({ imdbId: "", tmdbId: 0, malId: 0 });
        expect(idsOf(movie({ url: "tt0133093" })).imdbId).toBe("");
    });
});

describe("sourceKeyOf", () => {
    it("keys an anime by its MAL id only", () => {
        expect(sourceKeyOf(movie({ type: "Anime", malId: 5114, imdbId: "tt1" }))).toBe("mal:5114");
        expect(sourceKeyOf(movie({ type: "Anime", imdbId: "tt1" }))).toBeNull();
    });

    it("keys a film or series by IMDb, else TMDB", () => {
        expect(sourceKeyOf(movie({ imdbId: "tt1", tmdbId: 2 }))).toBe("imdb:tt1");
        expect(sourceKeyOf(movie({ tmdbId: 603 }))).toBe("tmdb:movie:603");
        expect(sourceKeyOf(series([], { tmdbId: 1396 }))).toBe("tmdb:tv:1396");
    });

    it("has no key without a source id", () => {
        expect(sourceKeyOf(movie({ malId: 5 }))).toBeNull();
        expect(sourceKeyOf(movie())).toBeNull();
    });
});
