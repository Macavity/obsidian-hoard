import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import type { AddDone, AddFormContext, AddHit, AddKind } from "../../add/exports";
import type { SourceName } from "../domain/ranking";
import type { SourceIds } from "../domain/sourceKey";
import type { TitleLink } from "../domain/titleLink";
import type { WatchEntry } from "../domain/model";
import { movie } from "../domain/entryFakes";
import { formDriver } from "../../../../test/helpers/formDriver";
import { type AddSettings, createWatchlistAddProvider } from "./watchlistAddProvider";

const NOW = new Date(2026, 10, 24, 15, 30);

const SETTINGS: AddSettings = {
    priorities: [{ name: "Medium", color: "#222222" }],
    ratingTiers: [],
    halfStarRatings: false,
    dateFormat: "iso",
    watchPlatforms: [],
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: false,
};

const matrixHit: MediaHit = hitOf("tmdb", "movie", { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "https://img.example/matrix.jpg" });

const matrixDetails: MediaDetails = detailsOf({ ...matrixHit, imdbId: "tt0133093" }, {
    url: "https://www.imdb.com/title/tt0133093/",
    runtime: 136,
    director: ["Lana Wachowski", "Lilly Wachowski"],
    cast: ["Keanu Reeves"],
    trailerUrl: "https://www.youtube.com/watch?v=abc",
    ratings: [{ kind: "imdb", value: 8.7, votes: 2_100_000 }],
});

interface ProviderSetup {
    entries?: WatchEntry[];
    hits?: MediaHit[];
    skipped?: SourceName[];
    details?: LookupResult<MediaDetails> | Promise<LookupResult<MediaDetails>>;
    link?: LookupResult<MediaDetails>;
}

function setup(opts: ProviderSetup = {}) {
    const entries = opts.entries ?? [];
    const gateway = {
        search: vi.fn((_kind: MediaKind, _query: string) => Promise.resolve({ hits: opts.hits ?? [], skipped: opts.skipped ?? [] })),
        details: vi.fn((_kind: MediaKind, _ids: SourceIds) => Promise.resolve(opts.details ?? found(matrixDetails))),
        resolveLink: vi.fn((_link: TitleLink) => Promise.resolve(opts.link ?? found(matrixDetails))),
    };
    const writer = {
        create: vi.fn((e: WatchEntry): Promise<string | null> => Promise.resolve(e.id)),
        nameTaken: vi.fn((name: string) => entries.some((e) => e.name.toLowerCase() === name.toLowerCase())),
    };
    const refresh = { adopt: vi.fn((_id: string, _d: MediaDetails) => Promise.resolve()) };
    const done = vi.fn((_r: AddDone) => undefined);
    const back = vi.fn();
    const provider = createWatchlistAddProvider(gateway, { list: () => entries }, writer, refresh, { get: () => SETTINGS }, () => false, () => NOW);
    /** Opens step 2 for `hit` (null: by hand) the way the dialog does and waits for the form. */
    const pick = async (kind: AddKind, hit: AddHit | null, query = ""): Promise<HTMLElement> => {
        const host = document.body.createDiv();
        const ctx: AddFormContext = { kind, hit, query, back, done };
        provider.renderForm(host, ctx);
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        return host;
    };
    return { provider, gateway, writer, refresh, done, pick };
}

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

const asHit = (p: ReturnType<typeof setup>["provider"], kind: AddKind, query: string): Promise<AddHit> =>
    p.search(kind, query).then((s) => {
        const hit = s.hits[0];
        if (!hit) throw new Error("no hit");
        return hit;
    });

describe("watchlist add provider: search", () => {
    it("serves anime, series and movies", () => {
        expect(setup().provider.kinds).toEqual(["anime", "series", "movie"]);
    });

    it("maps the hits of the sources: title, kind and date, cover", async () => {
        const { provider, gateway } = setup({ hits: [matrixHit, hitOf("cinemeta", "movie", { imdbId: "tt0234215", title: "The Matrix Reloaded" })] });
        const { hits, note } = await provider.search("movie", "matrix");
        expect(gateway.search).toHaveBeenCalledWith("movie", "matrix");
        expect(hits.map((h) => [h.kind, h.title, h.meta, h.thumbUrl, h.inLibrary])).toEqual([
            ["movie", "The Matrix", "Movie · 1999-03-31", "https://img.example/matrix.jpg", false],
            ["movie", "The Matrix Reloaded", "Movie", undefined, false],
        ]);
        expect(note).toBeUndefined();
    });

    it("marks a hit the watchlist holds, by id or by title", async () => {
        const entries = [movie({ name: "Heat", tmdbId: 603 }), movie({ id: "Movie/Reloaded", name: "The Matrix: Reloaded" })];
        const { provider } = setup({ entries, hits: [matrixHit, hitOf("cinemeta", "movie", { imdbId: "tt0234215", title: "The Matrix Reloaded" }), hitOf("cinemeta", "movie", { title: "Heat 2" })] });
        expect((await provider.search("movie", "matrix")).hits.map((h) => h.inLibrary)).toEqual([true, true, false]);
    });

    it("names the sources that were skipped", async () => {
        const { provider } = setup({ hits: [matrixHit], skipped: ["tmdb", "omdb"] });
        expect((await provider.search("movie", "matrix")).note).toBe("TMDB, OMDb did not answer; these results come from the next source.");
    });

    it("lets a search where every source failed fail", async () => {
        const { provider, gateway } = setup();
        gateway.search.mockRejectedValueOnce(new Error("down"));
        await expect(provider.search("anime", "frieren")).rejects.toThrow("down");
    });
});

describe("watchlist add provider: pasted links", () => {
    it("leaves text that is no link to the search", async () => {
        const { provider, gateway } = setup();
        expect(await provider.resolveUrl?.("the matrix")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });

    it("turns a link into its hit, and the form asks no second time", async () => {
        const { provider, gateway, pick } = setup({ entries: [movie({ imdbId: "tt0133093" })] });
        const hit = await provider.resolveUrl?.("https://www.imdb.com/title/tt0133093/");
        expect(gateway.resolveLink).toHaveBeenCalledWith({ kind: "imdb", imdbId: "tt0133093" });
        expect(hit).toMatchObject({ kind: "movie", title: "The Matrix", inLibrary: true });
        if (!hit || "message" in hit) throw new Error("no hit");
        const host = await pick("movie", hit);
        expect(gateway.details).not.toHaveBeenCalled();
        expect(host.querySelector<HTMLInputElement>('[aria-label="Duration (min)"]')?.value).toBe("136");
    });

    it("points to the key for a TMDB link without one, and says when a link leads nowhere", async () => {
        expect(await setup({ link: NO_KEY }).provider.resolveUrl?.("https://www.themoviedb.org/movie/603")).toEqual({
            message: "This is a TMDB link. Add a TMDB key in the settings to open it.",
        });
        expect(await setup({ link: NOT_FOUND }).provider.resolveUrl?.("https://anilist.co/anime/1")).toEqual({ message: "Nothing was found for this link." });
        expect(await setup({ link: FAILED }).provider.resolveUrl?.("https://myanimelist.net/anime/1")).toEqual({ message: "The link could not be looked up. Try again later." });
    });
});

describe("watchlist add provider: step 2 and saving", () => {
    it("asks for the details once with the ids of the hit and prefills the form", async () => {
        const { provider, gateway, pick } = setup({ hits: [matrixHit] });
        const host = await pick("movie", await asHit(provider, "movie", "matrix"));
        expect(gateway.details).toHaveBeenCalledTimes(1);
        expect(gateway.details).toHaveBeenCalledWith("movie", { imdbId: "", tmdbId: 603, malId: 0 });
        const d = formDriver(host);
        expect(d.field<HTMLSelectElement>("Type").value).toBe("Movie");
        expect(d.field<HTMLInputElement>("Title").value).toBe("The Matrix");
        expect(d.field<HTMLInputElement>("Release date").value).toBe("1999-03-31");
    });

    it("creates the note from the picked hit and hands the api data to the cache", async () => {
        const { provider, writer, refresh, done, pick } = setup({ hits: [matrixHit] });
        const form = await pick("movie", await asHit(provider, "movie", "matrix"));
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(
            expect.objectContaining({ type: "Movie", name: "The Matrix", imdbId: "tt0133093", tmdbId: 603, cover: matrixDetails.posterUrl, director: [], cast: [], studio: [], trailer: "", communityRating: 0 }),
        );
        expect(refresh.adopt).toHaveBeenCalledWith("Movie/The Matrix", matrixDetails);
        expect(Notice.shown).toContain('"The Matrix" added to Hoard.');
        expect(done).toHaveBeenCalledWith({ kind: "movie", id: "Movie/The Matrix" });
    });

    it("starts from what the hit carries when the details fail, and hands nothing to the cache", async () => {
        const { provider, writer, refresh, done, pick } = setup({ hits: [matrixHit], details: FAILED });
        const form = await pick("movie", await asHit(provider, "movie", "matrix"));
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ name: "The Matrix", tmdbId: 603, cover: matrixHit.posterUrl }));
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledTimes(1);
    });

    it("opens the blank form with the type of the kind for an entry by hand", async () => {
        const { gateway, writer, refresh, done, pick } = setup();
        const d = formDriver(await pick("anime", null, "frieren"));
        expect(d.field<HTMLSelectElement>("Type").value).toBe("Anime");
        expect(d.field<HTMLInputElement>("Title").value).toBe("frieren");
        await d.submit();
        expect(gateway.details).not.toHaveBeenCalled();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Anime/frieren", type: "Anime", imdbId: "", malId: 0, cover: "" }));
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith({ kind: "anime", id: "Anime/frieren" });
    });

    it("asks once before adding a name another entry has", async () => {
        const { provider, writer, pick } = setup({ hits: [matrixHit], entries: [movie({ name: "the matrix" })] });
        const form = await pick("movie", await asHit(provider, "movie", "matrix"));
        const d = formDriver(form);
        await d.submit();
        expect(writer.create).not.toHaveBeenCalled();
        d.button("Continue").click();
        await vi.waitFor(() => expect(writer.create).toHaveBeenCalledTimes(1));
    });

    it("reports nothing and stays when the note could not be created", async () => {
        const { provider, writer, refresh, done, pick } = setup({ hits: [matrixHit] });
        writer.create.mockResolvedValueOnce(null);
        await formDriver(await pick("movie", await asHit(provider, "movie", "matrix"))).submit();
        expect(Notice.shown).toEqual([]);
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).not.toHaveBeenCalled();
    });

    it("still finishes when the cache cannot keep the source data", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { provider, refresh, done, pick } = setup({ hits: [matrixHit] });
        refresh.adopt.mockRejectedValueOnce(new Error("full"));
        await formDriver(await pick("movie", await asHit(provider, "movie", "matrix"))).submit();
        expect(error).toHaveBeenCalledWith("[Hoard] could not keep the source data", expect.any(Error));
        expect(done).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it("applies the rules for a new entry: a future release date makes it To be released", async () => {
        const future = detailsOf(hitOf("tmdb", "movie", { tmdbId: 1, title: "Dune 3", releaseDate: "2027-12-17" }), {});
        const { provider, writer, pick } = setup({ hits: [future], details: found(future) });
        await formDriver(await pick("movie", await asHit(provider, "movie", "dune"))).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ status: "To be released", dateAdded: NOW.toISOString() }));
    });
});
