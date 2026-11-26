import { describe, expect, it } from "vitest";
import { parseTitleLink } from "./titleLink";

describe("parseTitleLink", () => {
    it("reads an IMDb link, with or without language prefix", () => {
        expect(parseTitleLink("https://www.imdb.com/title/tt0133093/")).toEqual({ kind: "imdb", imdbId: "tt0133093" });
        expect(parseTitleLink("imdb.com/de/title/TT0133093?ref=x")).toEqual({ kind: "imdb", imdbId: "tt0133093" });
    });

    it("reads a bare IMDb id, but only as the whole text", () => {
        expect(parseTitleLink("  tt0133093 ")).toEqual({ kind: "imdb", imdbId: "tt0133093" });
        expect(parseTitleLink("watch tt0133093 later")).toBeNull();
    });

    it("reads TMDB movie and tv links", () => {
        expect(parseTitleLink("https://www.themoviedb.org/movie/603-the-matrix")).toEqual({ kind: "tmdb", media: "movie", tmdbId: 603 });
        expect(parseTitleLink("themoviedb.org/tv/1396?lang=de")).toEqual({ kind: "tmdb", media: "series", tmdbId: 1396 });
    });

    it("reads MyAnimeList and AniList anime links", () => {
        expect(parseTitleLink("https://myanimelist.net/anime/5114/Fullmetal")).toEqual({ kind: "mal", malId: 5114 });
        expect(parseTitleLink("https://anilist.co/anime/5114/")).toEqual({ kind: "anilist", anilistId: 5114 });
    });

    it("ignores free text and manga links", () => {
        expect(parseTitleLink("The Matrix")).toBeNull();
        expect(parseTitleLink("https://myanimelist.net/manga/2")).toBeNull();
        expect(parseTitleLink("")).toBeNull();
    });
});
