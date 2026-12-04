import { describe, expect, it, vi } from "vitest";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import type { SourceName } from "../domain/ranking";
import type { TitleLink } from "../domain/titleLink";
import type { WatchEntry } from "../domain/model";
import { movie } from "../domain/entryFakes";
import { createWatchlistAddFinder } from "./watchlistAddFinder";

const matrixHit: MediaHit = hitOf("tmdb", "movie", { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "https://img.example/matrix.jpg" });

const matrixDetails: MediaDetails = detailsOf({ ...matrixHit, imdbId: "tt0133093" }, { url: "https://www.imdb.com/title/tt0133093/", runtime: 136 });

interface FinderSetup {
    entries?: WatchEntry[];
    hits?: MediaHit[];
    skipped?: SourceName[];
    link?: LookupResult<MediaDetails>;
}

function setup(opts: FinderSetup = {}) {
    const entries = opts.entries ?? [];
    const gateway = {
        search: vi.fn((_kind: MediaKind, _query: string) => Promise.resolve({ hits: opts.hits ?? [], skipped: opts.skipped ?? [] })),
        resolveLink: vi.fn((_link: TitleLink) => Promise.resolve(opts.link ?? found(matrixDetails))),
    };
    return { finder: createWatchlistAddFinder(gateway, { list: () => entries }), gateway };
}

describe("watchlist add finder: search", () => {
    it("serves anime, series and movies", () => {
        expect(setup().finder.kinds).toEqual(["anime", "series", "movie"]);
    });

    it("maps the hits of the sources: title, kind and date, cover", async () => {
        const { finder, gateway } = setup({ hits: [matrixHit, hitOf("cinemeta", "movie", { imdbId: "tt0234215", title: "The Matrix Reloaded" })] });
        const { hits, note } = await finder.search("movie", "matrix");
        expect(gateway.search).toHaveBeenCalledWith("movie", "matrix");
        expect(hits.map((h) => [h.kind, h.title, h.meta, h.thumbUrl, h.inLibrary])).toEqual([
            ["movie", "The Matrix", "Movie · 1999-03-31", "https://img.example/matrix.jpg", false],
            ["movie", "The Matrix Reloaded", "Movie", undefined, false],
        ]);
        expect(hits[0]?.payload).toEqual({ hit: matrixHit });
        expect(note).toBeUndefined();
    });

    it("marks a hit the watchlist holds, by id or by title", async () => {
        const entries = [movie({ name: "Heat", tmdbId: 603 }), movie({ id: "Movie/Reloaded", name: "The Matrix: Reloaded" })];
        const { finder } = setup({ entries, hits: [matrixHit, hitOf("cinemeta", "movie", { imdbId: "tt0234215", title: "The Matrix Reloaded" }), hitOf("cinemeta", "movie", { title: "Heat 2" })] });
        expect((await finder.search("movie", "matrix")).hits.map((h) => h.inLibrary)).toEqual([true, true, false]);
    });

    it("names the sources that were skipped", async () => {
        const { finder } = setup({ hits: [matrixHit], skipped: ["tmdb", "omdb"] });
        expect((await finder.search("movie", "matrix")).note).toBe("TMDB, OMDb did not answer; these results come from the next source.");
    });

    it("lets a search where every source failed fail", async () => {
        const { finder, gateway } = setup();
        gateway.search.mockRejectedValueOnce(new Error("down"));
        await expect(finder.search("anime", "frieren")).rejects.toThrow("down");
    });

    it("finds nothing for a kind that is not its own", async () => {
        const { finder, gateway } = setup({ hits: [matrixHit] });
        expect(await finder.search("book", "dune")).toEqual({ hits: [] });
        expect(gateway.search).not.toHaveBeenCalled();
    });
});

describe("watchlist add finder: pasted links", () => {
    it("leaves text that is no link to the search", async () => {
        const { finder, gateway } = setup();
        expect(await finder.resolveUrl?.("the matrix")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });

    it("puts the resolved link's details into the payload", async () => {
        const { finder, gateway } = setup({ entries: [movie({ imdbId: "tt0133093" })] });
        const hit = await finder.resolveUrl?.("https://www.imdb.com/title/tt0133093/");
        expect(gateway.resolveLink).toHaveBeenCalledWith({ kind: "imdb", imdbId: "tt0133093" });
        if (!hit || "message" in hit) throw new Error("expected a hit");
        expect(hit).toMatchObject({ kind: "movie", title: "The Matrix", inLibrary: true });
        expect(hit.payload).toEqual({ hit: matrixDetails, details: matrixDetails });
    });

    it("points to the key for a TMDB link without one, and says when a link leads nowhere", async () => {
        expect(await setup({ link: NO_KEY }).finder.resolveUrl?.("https://www.themoviedb.org/movie/603")).toEqual({
            message: "This is a TMDB link. Add a TMDB key in the settings to open it.",
        });
        expect(await setup({ link: NOT_FOUND }).finder.resolveUrl?.("https://anilist.co/anime/1")).toEqual({ message: "Nothing was found for this link." });
        expect(await setup({ link: FAILED }).finder.resolveUrl?.("https://myanimelist.net/anime/1")).toEqual({ message: "The link could not be looked up. Try again later." });
    });
});
