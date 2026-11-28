import { afterEach, describe, expect, it, vi } from "vitest";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import { FAILED, found, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails, MediaKind } from "../../../shared/api/mediaTypes";
import type { CollectionPart } from "../domain/collectionMatch";
import type { WatchEntry } from "../domain/model";
import type { SourceIds } from "../domain/sourceKey";
import { createPartAdder } from "./collectionAdd";
import type { AddSettings } from "./watchlistAddProvider";

const NOW = new Date(2026, 10, 25, 12, 0);

const SETTINGS: AddSettings = {
    priorities: [
        { name: "Low", color: "#1" },
        { name: "Medium", color: "#2" },
    ],
    ratingTiers: [],
    halfStarRatings: false,
    dateFormat: "iso",
    watchPlatforms: [],
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: true,
};

const part = (tmdbId: number, title: string, releaseDate = "", posterUrl = ""): CollectionPart => ({ tmdbId, title, releaseDate, posterUrl, ownedId: null });

const details = (tmdbId: number, fields: Partial<MediaDetails> = {}): MediaDetails =>
    detailsOf(hitOf("tmdb", "movie", { tmdbId, imdbId: `tt${tmdbId}`, title: `Film ${tmdbId}`, releaseDate: "2003-05-15", posterUrl: `https://img/${tmdbId}.jpg` }), {
        url: `https://www.themoviedb.org/movie/${tmdbId}`,
        runtime: 138,
        director: ["Someone"],
        ...fields,
    });

function setup(answers: Record<number, LookupResult<MediaDetails> | "throws">, created: (e: WatchEntry) => string | null = (e) => e.id) {
    const gateway = {
        details: vi.fn((_kind: MediaKind, ids: SourceIds) => {
            const answer = answers[ids.tmdbId] ?? FAILED;
            return answer === "throws" ? Promise.reject(new Error("net")) : Promise.resolve(answer);
        }),
    };
    const writer = { create: vi.fn((e: WatchEntry) => Promise.resolve(created(e))) };
    const refresh = { adopt: vi.fn((_id: string, _d: MediaDetails) => Promise.resolve()) };
    const add = createPartAdder(gateway, writer, refresh, { get: () => SETTINGS }, () => NOW);
    return { add, gateway, writer, refresh };
}

afterEach(() => vi.restoreAllMocks());

describe("createPartAdder", () => {
    it("adds each part one after the other as a film to watch, with the note fields only", async () => {
        const { add, gateway, writer, refresh } = setup({ 604: found(details(604)), 605: found(details(605, { posterUrl: "", title: "" })) });
        const progress = vi.fn();
        const result = await add([part(604, "Reloaded"), part(605, "Revolutions", "2003-11-05", "https://img/part.jpg")], progress);
        expect(result).toEqual({ added: 2, failed: 0 });
        expect(progress.mock.calls).toEqual([
            [1, 2],
            [2, 2],
        ]);
        expect(gateway.details).toHaveBeenNthCalledWith(1, "movie", { imdbId: "", tmdbId: 604, malId: 0 });
        const [first, second] = writer.create.mock.calls.map(([e]) => e);
        expect(first).toMatchObject({
            id: "Movie/Film 604",
            name: "Film 604",
            type: "Movie",
            status: "Plan to watch",
            priority: "Medium",
            imdbId: "tt604",
            tmdbId: 604,
            cover: "https://img/604.jpg",
            runtime: 138,
            releaseDate: "2003-05-15",
            url: "https://www.themoviedb.org/movie/604",
            director: [],
            cast: [],
        });
        expect(second).toMatchObject({ name: "Revolutions", cover: "https://img/part.jpg", tmdbId: 605 });
        expect(refresh.adopt).toHaveBeenCalledWith("Movie/Film 604", details(604));
    });

    it("counts parts whose details fail or whose note cannot be written", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { add, writer, refresh } = setup({ 1: found(details(1)), 2: FAILED, 3: "throws", 4: found(details(4)) }, (e) => (e.tmdbId === 4 ? null : e.id));
        const result = await add([part(1, "A"), part(2, "B"), part(3, "C"), part(4, "D")], vi.fn());
        expect(result).toEqual({ added: 1, failed: 3 });
        expect(writer.create).toHaveBeenCalledTimes(2);
        expect(refresh.adopt).toHaveBeenCalledOnce();
    });

    it("keeps an added part when its source data cannot be kept", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { add, refresh } = setup({ 1: found(details(1)) });
        refresh.adopt.mockReturnValueOnce(Promise.reject(new Error("cache")));
        expect(await add([part(1, "A")], vi.fn())).toEqual({ added: 1, failed: 0 });
        expect(log).toHaveBeenCalled();
    });
});
