import { describe, expect, it, vi } from "vitest";
import { LocalStore } from "../../../shared/storage/LocalStore";
import { SourceCache } from "./SourceCache";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

/** A LocalStore over an in-memory data file; `saved()` is what reached the file. */
async function memoryStore(initial?: unknown) {
    let file: unknown = initial;
    const store = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            file = d;
            return Promise.resolve();
        },
    });
    await store.load();
    return Object.assign(store, { saved: () => file });
}

async function make(initial?: unknown) {
    const clock = { now: 0 };
    const store = await memoryStore(initial);
    const cache = new SourceCache(store, () => clock.now);
    return { cache, clock, store };
}

describe("SourceCache", () => {
    it("retries a network failure after an hour and a miss after seven days", async () => {
        const { cache, clock } = await make();
        await cache.recordCheck("imdb:tt1", "credits", "transient");
        await cache.recordCheck("imdb:tt1", "studio", "notfound");
        clock.now = 59 * 60_000;
        expect(cache.due("imdb:tt1", "credits")).toBe(false);
        clock.now = 61 * 60_000;
        expect(cache.due("imdb:tt1", "credits")).toBe(true);
        expect(cache.due("imdb:tt1", "studio")).toBe(false);
        clock.now = 7 * DAY;
        expect(cache.due("imdb:tt1", "studio")).toBe(true);
    });

    it("never stores a network failure as a miss", async () => {
        const { cache, store } = await make();
        await cache.recordCheck("imdb:tt1", "trailer", "transient");
        expect(JSON.stringify(store.saved())).not.toContain("notfound");
        expect(JSON.stringify(store.saved())).toContain("transient");
    });

    it("is due for a field never checked, and never for nokey until reset", async () => {
        const { cache, clock } = await make();
        expect(cache.due("imdb:tt1", "poster")).toBe(true);
        await cache.recordCheck("imdb:tt1", "poster", "nokey");
        await cache.recordCheck("imdb:tt1", "seasons", "notfound");
        clock.now = 365 * DAY;
        expect(cache.due("imdb:tt1", "poster")).toBe(false);
        await cache.resetNoKey();
        expect(cache.due("imdb:tt1", "poster")).toBe(true);
        expect(cache.due("imdb:tt1", "seasons")).toBe(true);
        clock.now += HOUR;
        await cache.recordCheck("imdb:tt1", "seasons", "notfound");
        await cache.resetNoKey();
        expect(cache.due("imdb:tt1", "seasons")).toBe(false);
    });

    it("treats a found value as final", async () => {
        const { cache, clock } = await make();
        await cache.patch("imdb:tt1", { cast: ["Keanu Reeves"], studio: ["Warner"], trailer: "https://www.youtube.com/watch?v=a" });
        await cache.recordCheck("imdb:tt1", "poster", "ok");
        clock.now = 365 * DAY;
        for (const field of ["credits", "studio", "trailer", "poster"] as const) {
            expect(cache.due("imdb:tt1", field)).toBe(false);
        }
        expect(cache.due("imdb:tt1", "seasons")).toBe(true);
    });

    it("refetches a rating thirty days after it was fetched", async () => {
        const { cache, clock } = await make();
        expect(cache.due("imdb:tt1", "rating")).toBe(true);
        await cache.patch("imdb:tt1", { ratings: [{ kind: "imdb", value: 8.7, votes: 10 }], ratingsAt: 1 });
        clock.now = 29 * DAY;
        expect(cache.due("imdb:tt1", "rating")).toBe(false);
        clock.now = 30 * DAY + 1;
        expect(cache.due("imdb:tt1", "rating")).toBe(true);
        await cache.recordCheck("imdb:tt1", "rating", "transient");
        expect(cache.due("imdb:tt1", "rating")).toBe(false);
        clock.now += HOUR;
        expect(cache.due("imdb:tt1", "rating")).toBe(true);
    });

    it("keeps a rating found without a fetch time for thirty days after the check", async () => {
        const { cache, clock } = await make();
        await cache.recordCheck("mal:1", "rating", "ok");
        clock.now = 29 * DAY;
        expect(cache.due("mal:1", "rating")).toBe(false);
        clock.now = 30 * DAY;
        expect(cache.due("mal:1", "rating")).toBe(true);
    });

    it("merges patches, survives a reload and ignores broken stored data", async () => {
        const { cache, store } = await make();
        await cache.patch("imdb:tt1", { director: ["Lana Wachowski"] });
        await cache.patch("imdb:tt1", { cast: ["Keanu Reeves"] });
        await cache.recordCheck("imdb:tt1", "studio", "notfound");
        const reloaded = new SourceCache(await memoryStore(store.saved()), () => 0);
        expect(reloaded.get("imdb:tt1")).toMatchObject({ director: ["Lana Wachowski"], cast: ["Keanu Reeves"] });
        expect(reloaded.due("imdb:tt1", "studio")).toBe(false);
        expect(reloaded.get("imdb:tt2")).toBeUndefined();

        const broken = { version: 1, ui: { sources: { "imdb:tt1": { data: { director: "x", ratings: [{ kind: "zz" }] }, checks: { studio: { at: "x", result: "notfound" }, cast: { at: 1, result: "ok" } } }, bad: 3 } } };
        const fromBroken = new SourceCache(await memoryStore(broken), () => 0);
        expect(fromBroken.get("imdb:tt1")).toEqual({ director: [], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collection: null });
        expect(fromBroken.due("imdb:tt1", "studio")).toBe(true);
        expect(fromBroken.get("bad")).toBeUndefined();
    });

    it("prunes keys no entry uses any more", async () => {
        const { cache } = await make();
        await cache.patch("imdb:tt1", { cast: ["A"] });
        await cache.patch("imdb:tt2", { cast: ["B"] });
        await cache.prune(new Set(["imdb:tt2"]));
        expect(cache.get("imdb:tt1")).toBeUndefined();
        expect(cache.get("imdb:tt2")?.cast).toEqual(["B"]);
    });

    it("tells listeners which key changed until they unsubscribe", async () => {
        const { cache } = await make();
        const seen = vi.fn();
        const off = cache.onChange(seen);
        await cache.patch("imdb:tt1", { cast: ["A"] });
        await cache.recordCheck("mal:5", "rating", "nokey");
        await cache.resetNoKey();
        await cache.patch("imdb:tt2", { cast: ["B"] });
        await cache.prune(new Set(["imdb:tt2"]));
        off();
        await cache.patch("imdb:tt3", { cast: ["C"] });
        expect(seen.mock.calls.map(([key]: unknown[]) => key)).toEqual(["imdb:tt1", "mal:5", "mal:5", "imdb:tt2", "imdb:tt1", "mal:5"]);
    });
    it("saves once for a batch of changes and tells listeners each changed key once afterwards", async () => {
        const { cache, store } = await make();
        const writes = vi.spyOn(store, "set");
        const seen = vi.fn();
        cache.onChange(seen);
        await cache.batch(async () => {
            await cache.patch("imdb:tt1", { cast: ["A"] });
            await cache.recordCheck("imdb:tt1", "credits", "ok");
            await cache.recordCheck("imdb:tt2", "studio", "notfound");
            expect(writes).not.toHaveBeenCalled();
            expect(seen).not.toHaveBeenCalled();
            expect(cache.get("imdb:tt1")?.cast).toEqual(["A"]);
        });
        expect(writes).toHaveBeenCalledTimes(1);
        expect(seen.mock.calls.map(([key]: unknown[]) => key)).toEqual(["imdb:tt1", "imdb:tt2"]);
    });

    it("saves what a failing batch changed and writes nothing for an empty one", async () => {
        const { cache, store } = await make();
        const writes = vi.spyOn(store, "set");
        await cache.batch(() => Promise.resolve());
        expect(writes).not.toHaveBeenCalled();
        await expect(cache.batch(async () => {
            await cache.patch("imdb:tt1", { cast: ["A"] });
            throw new Error("boom");
        })).rejects.toThrow("boom");
        expect(writes).toHaveBeenCalledTimes(1);
    });

    describe("collection", () => {
        const COLLECTION = {
            id: 2344,
            name: "The Matrix Collection",
            overview: "",
            posterUrl: "",
            parts: [
                { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
                { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "" },
            ],
        };

        it("asks a found collection again 30 days after its check, held value or not", async () => {
            const { cache, clock } = await make();
            expect(cache.due("tmdb:movie:603", "collection")).toBe(true);
            await cache.patch("tmdb:movie:603", { collection: COLLECTION });
            await cache.recordCheck("tmdb:movie:603", "collection", "ok");
            clock.now = 29 * DAY;
            expect(cache.due("tmdb:movie:603", "collection")).toBe(false);
            clock.now = 30 * DAY;
            expect(cache.due("tmdb:movie:603", "collection")).toBe(true);
        });

        it("asks a film without a collection again after seven days", async () => {
            const { cache, clock } = await make();
            await cache.recordCheck("tmdb:movie:1", "collection", "notfound");
            clock.now = 6 * DAY;
            expect(cache.due("tmdb:movie:1", "collection")).toBe(false);
            clock.now = 7 * DAY;
            expect(cache.due("tmdb:movie:1", "collection")).toBe(true);
        });

        it("reads a stored collection back and a broken, missing or one-part one as none", async () => {
            const { cache } = await make({
                version: 1,
                ui: {
                    sources: {
                        "tmdb:movie:603": { data: { collection: COLLECTION }, checks: {} },
                        "tmdb:movie:9": { data: { collection: { id: "x" } }, checks: {} },
                        "imdb:tt1": { data: {}, checks: {} },
                        "tmdb:movie:7": { data: { collection: { ...COLLECTION, parts: [COLLECTION.parts[0], { tmdbId: "x" }] } }, checks: {} },
                    },
                },
            });
            expect(cache.get("tmdb:movie:603")?.collection).toEqual(COLLECTION);
            expect(cache.get("tmdb:movie:9")?.collection).toBeNull();
            expect(cache.get("imdb:tt1")?.collection).toBeNull();
            expect(cache.get("tmdb:movie:7")?.collection).toBeNull();
        });
    });
});
