import { describe, expect, it } from "vitest";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import { compose, SEARCH_ORDER, seasonsInDoubt } from "./ranking";

function details(fields: Partial<MediaDetails>): MediaDetails {
    return {
        source: "tmdb", kind: "movie", imdbId: "", tmdbId: 0, malId: 0, title: "", releaseDate: "", posterUrl: "",
        url: "", runtime: 0, seasons: [], director: [], cast: [], studio: [], trailerUrl: "", ratings: [],
        ...fields,
    };
}

describe("SEARCH_ORDER", () => {
    it("asks TMDB first and Tenrai for anime", () => {
        expect(SEARCH_ORDER).toEqual(["tmdb", "cinemeta", "omdb", "tenrai"]);
    });
});

describe("compose", () => {
    it("takes the first non-empty value per field", () => {
        const tmdb = details({ source: "tmdb", tmdbId: 603, title: "The Matrix", cast: ["Keanu Reeves"] });
        const cinemeta = details({ source: "cinemeta", imdbId: "tt0133093", title: "Matrix", posterUrl: "https://p", runtime: 136, seasons: [{ number: 1, name: "S1", episodes: 1, releaseDate: "" }] });
        const omdb = details({ source: "omdb", director: ["Lana Wachowski"], cast: ["Other"], trailerUrl: "https://t" });
        expect(compose([tmdb, cinemeta, omdb])).toMatchObject({
            source: "tmdb", kind: "movie", title: "The Matrix", imdbId: "tt0133093", tmdbId: 603, posterUrl: "https://p",
            runtime: 136, director: ["Lana Wachowski"], cast: ["Keanu Reeves"], trailerUrl: "https://t",
            seasons: [{ number: 1, name: "S1", episodes: 1, releaseDate: "" }],
        });
    });

    it("names the source the seasons came from", () => {
        const s1 = [{ number: 1, name: "Season 1", episodes: 8, releaseDate: "" }];
        const tmdb = details({ source: "tmdb", kind: "series" });
        expect(compose([tmdb, details({ source: "omdb", kind: "series", seasons: s1 })]).seasonsSource).toBe("omdb");
        expect(compose([tmdb]).seasonsSource).toBeUndefined();
    });

    it("takes studio from TMDB or Tenrai only", () => {
        const omdb = details({ source: "omdb", studio: ["Omdb Studio"] });
        expect(compose([omdb]).studio).toEqual([]);
        expect(compose([omdb, details({ source: "tmdb", studio: ["Warner"] })]).studio).toEqual(["Warner"]);
        expect(compose([details({ source: "tenrai", kind: "anime", studio: ["Bones"] })]).studio).toEqual(["Bones"]);
    });

    it("ranks the IMDb rating OMDb before Cinemeta and RT from OMDb only", () => {
        const cinemeta = details({ source: "cinemeta", ratings: [{ kind: "imdb", value: 8.6, votes: 0 }, { kind: "rt", value: 1, votes: 0 }] });
        const omdb = details({ source: "omdb", ratings: [{ kind: "imdb", value: 8.7, votes: 2000 }, { kind: "rt", value: 88, votes: 0 }] });
        expect(compose([cinemeta, omdb]).ratings).toEqual([{ kind: "imdb", value: 8.7, votes: 2000 }, { kind: "rt", value: 88, votes: 0 }]);
        expect(compose([cinemeta]).ratings).toEqual([{ kind: "imdb", value: 8.6, votes: 0 }]);
    });

    it("takes the MAL score from Tenrai", () => {
        const tenrai = details({ source: "tenrai", kind: "anime", ratings: [{ kind: "mal", value: 9.1, votes: 5 }] });
        expect(compose([tenrai]).ratings).toEqual([{ kind: "mal", value: 9.1, votes: 5 }]);
    });
});

describe("seasonsInDoubt", () => {
    const s1 = [{ number: 1, name: "Season 1", episodes: 8, releaseDate: "" }];
    it("doubts the seasons only when a source at or above theirs failed", () => {
        expect(seasonsInDoubt({ ...details({ seasons: s1 }), failed: ["omdb"] })).toBe(false);
        expect(seasonsInDoubt({ ...details({ seasons: s1 }), failed: ["cinemeta"] })).toBe(false);
        expect(seasonsInDoubt({ ...details({ source: "cinemeta", seasons: s1 }), failed: ["tmdb"] })).toBe(true);
        expect(seasonsInDoubt({ ...details({ seasons: s1 }), seasonsSource: "omdb", failed: ["cinemeta"] })).toBe(true);
        expect(seasonsInDoubt({ ...details({ seasons: s1 }), failed: ["unknown"] })).toBe(true);
        expect(seasonsInDoubt(details({ seasons: s1 }))).toBe(false);
    });
});
