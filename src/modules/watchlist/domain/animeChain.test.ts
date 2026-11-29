import { describe, expect, it } from "vitest";
import type { AnimeRelations, MediaDetails } from "../../../shared/api/mediaTypes";
import { chainSeasons, isRoot, nextLink } from "./animeChain";

const tv = (malId: number) => ({ malId, mediaType: "TV" });
const rel = (mediaType: string, prequels = [] as AnimeRelations["prequels"], sequels = [] as AnimeRelations["sequels"]): AnimeRelations => ({
    mediaType,
    prequels,
    sequels,
});

/** A chain link as the gateway hands it over: a details record of one MAL entry. */
function link(malId: number, mediaType: string, episodes: number, releaseDate = ""): MediaDetails {
    return {
        source: "tenrai", kind: "anime", imdbId: "", tmdbId: 0, malId, title: `#${malId}`, releaseDate, posterUrl: "",
        url: "", runtime: 0, director: [], cast: [], studio: [], trailerUrl: "", ratings: [],
        seasons: episodes > 0 ? [{ number: 1, name: "Season 1", episodes, releaseDate, malId }] : [],
        anime: rel(mediaType),
    };
}

describe("isRoot", () => {
    it("is a TV or ONA entry without a TV or ONA prequel", () => {
        expect(isRoot(rel("TV"))).toBe(true);
        expect(isRoot(rel("ONA", [{ malId: 2, mediaType: "OVA" }]))).toBe(true);
        expect(isRoot(rel("TV", [tv(2)]))).toBe(false);
        expect(isRoot(rel("TV", [{ malId: 2, mediaType: "ONA" }]))).toBe(false);
    });

    it("is never a film, and counts a prequel of unknown type as a season", () => {
        expect(isRoot(rel("Movie"))).toBe(false);
        expect(isRoot(rel("TV", [{ malId: 2, mediaType: "" }]))).toBe(false);
        expect(isRoot(undefined)).toBe(false);
    });
});

describe("nextLink", () => {
    it("takes the first TV or ONA sequel, else the first of any type", () => {
        expect(nextLink(rel("TV", [], [{ malId: 5, mediaType: "Movie" }, tv(6), tv(7)]))).toEqual(tv(6));
        expect(nextLink(rel("TV", [], [{ malId: 5, mediaType: "Movie" }, { malId: 8, mediaType: "OVA" }]))).toEqual({ malId: 5, mediaType: "Movie" });
        expect(nextLink(rel("TV"))).toBeUndefined();
    });
});

describe("chainSeasons", () => {
    it("makes a season of every TV or ONA link, numbered among them, through a film", () => {
        const seasons = chainSeasons([link(1, "TV", 13, "2020-07-04"), link(2, "Movie", 1), link(3, "ONA", 12, "2023-01-08")]);
        expect(seasons).toEqual([
            { number: 1, name: "Season 1", episodes: 13, releaseDate: "2020-07-04", malId: 1 },
            { number: 2, name: "Season 2", episodes: 12, releaseDate: "2023-01-08", malId: 3 },
        ]);
    });

    it("skips a link without episode count but keeps its number", () => {
        expect(chainSeasons([link(1, "TV", 13), link(2, "TV", 0), link(3, "TV", 12)]).map((s) => s.name)).toEqual(["Season 1", "Season 3"]);
    });
});
