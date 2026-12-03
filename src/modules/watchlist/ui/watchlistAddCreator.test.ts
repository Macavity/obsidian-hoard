import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { FAILED, found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaHit, MediaKind } from "../../../shared/api/mediaTypes";
import type { AddDone, AddFormContext, AddHit, AddKind } from "../../add/exports";
import type { SourceIds } from "../domain/sourceKey";
import type { WatchEntry } from "../domain/model";
import { movie } from "../domain/entryFakes";
import { formDriver } from "../../../../test/helpers/formDriver";
import type { MediaPayload } from "./watchlistAddFinder";
import { type AddSettings, createWatchlistAddCreator } from "./watchlistAddCreator";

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

const addHit = (payload: MediaPayload, inLibrary = false): AddHit<MediaPayload> => ({
    kind: payload.hit.kind,
    title: payload.hit.title,
    meta: "",
    inLibrary,
    payload,
});

interface CreatorSetup {
    entries?: WatchEntry[];
    details?: LookupResult<MediaDetails> | Promise<LookupResult<MediaDetails>>;
}

function setup(opts: CreatorSetup = {}) {
    const entries = opts.entries ?? [];
    const gateway = { details: vi.fn((_kind: MediaKind, _ids: SourceIds) => Promise.resolve(opts.details ?? found(matrixDetails))) };
    const writer = {
        create: vi.fn((e: WatchEntry): Promise<string | null> => Promise.resolve(e.id)),
        nameTaken: vi.fn((name: string) => entries.some((e) => e.name.toLowerCase() === name.toLowerCase())),
    };
    const refresh = { adopt: vi.fn((_id: string, _d: MediaDetails) => Promise.resolve()) };
    const done = vi.fn((_r: AddDone) => undefined);
    const creator = createWatchlistAddCreator({ gateway, entries: { list: () => entries }, writer, refresh, settings: { get: () => SETTINGS }, isPhone: () => false, now: () => NOW });
    const ctx = (kind: AddKind, query = ""): AddFormContext => ({ kind, query, back: vi.fn(), done });
    const waitForm = async (host: HTMLElement): Promise<HTMLElement> => {
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        return host;
    };
    /** Opens step 2 for `payload` the way the dialog does and waits for the form. */
    const pick = async (payload: MediaPayload, inLibrary = false): Promise<HTMLElement> => {
        const host = document.body.createDiv();
        creator.hitForm(host, addHit(payload, inLibrary), ctx(payload.hit.kind));
        return waitForm(host);
    };
    /** Opens the form for an entry by hand. */
    const byHand = async (kind: AddKind, query = ""): Promise<HTMLElement> => {
        const host = document.body.createDiv();
        creator.handForm(host, ctx(kind, query));
        return waitForm(host);
    };
    return { creator, gateway, writer, refresh, done, pick, byHand, ctx };
}

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

describe("watchlist add creator: step 2 and saving", () => {
    it("asks for the details once with the ids of the hit and prefills the form", async () => {
        const { gateway, pick } = setup();
        const host = await pick({ hit: matrixHit });
        expect(gateway.details).toHaveBeenCalledTimes(1);
        expect(gateway.details).toHaveBeenCalledWith("movie", { imdbId: "", tmdbId: 603, malId: 0 });
        const d = formDriver(host);
        expect(d.field<HTMLSelectElement>("Type").value).toBe("Movie");
        expect(d.field<HTMLInputElement>("Title").value).toBe("The Matrix");
        expect(d.field<HTMLInputElement>("Release date").value).toBe("1999-03-31");
    });

    it("shows the hint for a hit that is in the library, and none otherwise", async () => {
        const { pick } = setup();
        expect((await pick({ hit: matrixHit }, true)).querySelector(".hoard-add-hint")).not.toBeNull();
        expect((await pick({ hit: matrixHit })).querySelector(".hoard-add-hint")).toBeNull();
    });

    it("asks no details for a hit whose payload already carries them", async () => {
        const { gateway, pick } = setup({ details: NOT_FOUND });
        const host = await pick({ hit: matrixDetails, details: matrixDetails });
        expect(gateway.details).not.toHaveBeenCalled();
        expect(host.querySelector<HTMLInputElement>('[aria-label="Duration (min)"]')?.value).toBe("136");
    });

    it("creates the note from the picked hit and hands the api data to the cache", async () => {
        const { writer, refresh, done, pick } = setup();
        const form = await pick({ hit: matrixHit });
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(
            expect.objectContaining({ type: "Movie", name: "The Matrix", imdbId: "tt0133093", tmdbId: 603, cover: matrixDetails.posterUrl, director: [], cast: [], studio: [], trailer: "", communityRating: 0 }),
        );
        expect(refresh.adopt).toHaveBeenCalledWith("Movie/The Matrix", matrixDetails);
        expect(Notice.shown).toContain('"The Matrix" added to Hoard.');
        expect(done).toHaveBeenCalledWith({ kind: "movie", id: "Movie/The Matrix" });
    });

    it("starts from what the hit carries when the details fail, and hands nothing to the cache", async () => {
        const { writer, refresh, done, pick } = setup({ details: FAILED });
        const form = await pick({ hit: matrixHit });
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ name: "The Matrix", tmdbId: 603, cover: matrixHit.posterUrl }));
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledTimes(1);
    });

    it("opens the blank form with the type of the kind for an entry by hand", async () => {
        const { gateway, writer, refresh, done, byHand } = setup();
        const d = formDriver(await byHand("anime", "frieren"));
        expect(d.field<HTMLSelectElement>("Type").value).toBe("Anime");
        expect(d.field<HTMLInputElement>("Title").value).toBe("frieren");
        await d.submit();
        expect(gateway.details).not.toHaveBeenCalled();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Anime/frieren", type: "Anime", imdbId: "", malId: 0, cover: "" }));
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith({ kind: "anime", id: "Anime/frieren" });
    });

    it("mounts nothing for an entry by hand of a kind that is not its own", () => {
        const { creator, ctx } = setup();
        const host = document.body.createDiv();
        const handle = creator.handForm(host, ctx("book"));
        expect(host.childElementCount).toBe(0);
        handle.destroy();
    });

    it("asks once before adding a name another entry has", async () => {
        const { writer, pick } = setup({ entries: [movie({ name: "the matrix" })] });
        const d = formDriver(await pick({ hit: matrixHit }));
        await d.submit();
        expect(writer.create).not.toHaveBeenCalled();
        d.button("Continue").click();
        await vi.waitFor(() => expect(writer.create).toHaveBeenCalledTimes(1));
    });

    it("reports nothing and stays when the note could not be created", async () => {
        const { writer, refresh, done, pick } = setup();
        writer.create.mockResolvedValueOnce(null);
        await formDriver(await pick({ hit: matrixHit })).submit();
        expect(Notice.shown).toEqual([]);
        expect(refresh.adopt).not.toHaveBeenCalled();
        expect(done).not.toHaveBeenCalled();
    });

    it("still finishes when the cache cannot keep the source data", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { refresh, done, pick } = setup();
        refresh.adopt.mockRejectedValueOnce(new Error("full"));
        await formDriver(await pick({ hit: matrixHit })).submit();
        expect(error).toHaveBeenCalledWith("[Hoard] could not keep the source data", expect.any(Error));
        expect(done).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it("applies the rules for a new entry: a future release date makes it To be released", async () => {
        const future = detailsOf(hitOf("tmdb", "movie", { tmdbId: 1, title: "Dune 3", releaseDate: "2027-12-17" }), {});
        const { writer, pick } = setup({ details: found(future) });
        await formDriver(await pick({ hit: future })).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ status: "To be released", dateAdded: NOW.toISOString() }));
    });
});
