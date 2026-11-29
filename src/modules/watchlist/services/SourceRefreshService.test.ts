import { describe, expect, it, vi } from "vitest";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { MediaDetails } from "../../../shared/api/mediaTypes";
import { LocalStore } from "../../../shared/storage/LocalStore";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { SourceData } from "../domain/sourceData";
import { watchGaps } from "../domain/gaps";
import { SourceCache } from "./SourceCache";
import { SourceRefreshService } from "./SourceRefreshService";

const DAY = 24 * 60 * 60_000;

const noDetails: MediaDetails = {
    source: "tmdb",
    kind: "movie",
    imdbId: "",
    tmdbId: 0,
    malId: 0,
    title: "",
    releaseDate: "",
    posterUrl: "",
    url: "",
    runtime: 0,
    seasons: [],
    director: [],
    cast: [],
    studio: [],
    trailerUrl: "",
    ratings: [],
};

const matrix = (fields: Partial<WatchEntry> = {}) => movie({ id: "Movie/Matrix", name: "The Matrix", imdbId: "tt0133093", ...fields });

interface Setup {
    entries: WatchEntry[];
    cached?: Partial<SourceData>;
    details?: LookupResult<MediaDetails>;
    tmdbKey?: boolean;
    saveFails?: boolean;
}

async function setup(s: Setup) {
    let file: unknown;
    const store = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            file = d;
            return Promise.resolve();
        },
    });
    await store.load();
    const clock = { now: 1_000 * DAY };
    const writes = vi.spyOn(store, "set");
    const cache = new SourceCache(store, () => clock.now);
    const notes = new Map(s.entries.map((e) => [e.id, e]));
    const entries = { get: (id: string) => notes.get(id), list: () => [...notes.values()] };
    const writer = {
        flush: vi.fn(() => Promise.resolve()),
        saveQuiet: vi.fn((before: WatchEntry, after: WatchEntry) => {
            if (s.saveFails) return Promise.resolve({ id: before.id, ok: false });
            notes.set(after.id, after);
            return Promise.resolve({ id: after.id, ok: true });
        }),
    };
    const gateway = {
        details: vi.fn(() => Promise.resolve(s.details ?? NOT_FOUND)),
        hasKey: vi.fn(() => s.tmdbKey ?? false),
    };
    const tasks: Promise<unknown>[] = [];
    const queue = {
        enqueue: <T>(task: () => Promise<T>): Promise<T> => {
            const p = task();
            tasks.push(p);
            return p;
        },
    };
    const service = new SourceRefreshService(entries, writer, cache, gateway, queue, () => clock.now);
    if (s.cached) await cache.patch("imdb:tt0133093", s.cached);
    const settled = async () => {
        while (tasks.length > 0) await tasks.shift();
    };
    return { service, cache, gateway, writer, clock, settled, writes, note: (id: string) => notes.get(id) };
}

describe("SourceRefreshService", () => {
    it("never empties credits and never replaces a cover the user set", async () => {
        const { service, cache, note } = await setup({
            entries: [matrix({ cover: "https://mine.example/c.jpg" })],
            cached: { director: ["Lana Wachowski"], cast: ["Keanu Reeves"] },
            details: found({ ...noDetails, posterUrl: "https://api.example/p.jpg", director: [], cast: [] }),
        });
        expect(await service.refresh("Movie/Matrix", "credits")).toBe("notfound");
        expect(await service.refreshEntry("Movie/Matrix")).toBe("done");
        expect(cache.get("imdb:tt0133093")?.director).toEqual(["Lana Wachowski"]);
        expect(note("Movie/Matrix")?.cover).toBe("https://mine.example/c.jpg");
    });

    it("saves the device cache once for a full refresh of one entry", async () => {
        const details = found({ ...noDetails, posterUrl: "https://api.example/p.jpg", director: ["Lana Wachowski"], cast: ["Keanu Reeves"], studio: ["Warner"], trailerUrl: "https://t.example/1", ratings: [{ kind: "imdb" as const, value: 8.7, votes: 1 }] });
        const { service, writes, cache } = await setup({ entries: [matrix()], details });
        expect(await service.refreshEntry("Movie/Matrix")).toBe("done");
        expect(writes).toHaveBeenCalledTimes(1);
        expect(cache.get("imdb:tt0133093")?.studio).toEqual(["Warner"]);
    });

    it("asks nothing for an entry without a source id", async () => {
        const { service, gateway, settled } = await setup({ entries: [movie({ id: "Movie/Heat" })] });
        expect(await service.refresh("Movie/Heat", "rating")).toBe("noid");
        expect(await service.refreshEntry("Movie/Heat")).toBe("noid");
        expect(await service.refreshEntry("Movie/Gone")).toBe("noid");
        service.refreshDue("Movie/Heat");
        service.queueCover("Movie/Heat");
        await settled();
        expect(gateway.details).not.toHaveBeenCalled();
    });

    it("leaves cache and note alone on a network failure and records it as transient", async () => {
        const { service, cache, writer, clock, settled } = await setup({
            entries: [matrix()],
            cached: { cast: ["Keanu Reeves"] },
            details: FAILED,
        });
        expect(await service.refresh("Movie/Matrix", "rating")).toBe("failed");
        expect(await service.refreshEntry("Movie/Matrix")).toBe("failed");
        service.queueCover("Movie/Matrix");
        await settled();
        expect(cache.get("imdb:tt0133093")?.cast).toEqual(["Keanu Reeves"]);
        expect(writer.saveQuiet).not.toHaveBeenCalled();
        expect(cache.due("imdb:tt0133093", "poster")).toBe(false);
        expect(cache.due("imdb:tt0133093", "rating")).toBe(false);
        clock.now += 61 * 60_000;
        expect(cache.due("imdb:tt0133093", "poster")).toBe(true);
        expect(cache.due("imdb:tt0133093", "rating")).toBe(true);
    });

    it("replaces the cover only when asked to refresh the poster", async () => {
        const details = found({ ...noDetails, posterUrl: "https://api.example/p.jpg" });
        const { service, note, writer } = await setup({ entries: [matrix({ cover: "https://mine.example/c.jpg" })], details });
        expect(await service.refresh("Movie/Matrix", "poster")).toBe("found");
        expect(note("Movie/Matrix")?.cover).toBe("https://api.example/p.jpg");
        expect(writer.saveQuiet).toHaveBeenCalledTimes(1);
    });

    it("reports a poster it could not write as failed and one the sources lack as not found", async () => {
        const withPoster = await setup({ entries: [matrix()], details: found({ ...noDetails, posterUrl: "https://api.example/p.jpg" }), saveFails: true });
        expect(await withPoster.service.refresh("Movie/Matrix", "poster")).toBe("failed");
        expect(withPoster.cache.due("imdb:tt0133093", "poster")).toBe(true);
        const without = await setup({ entries: [matrix()], details: found(noDetails) });
        expect(await without.service.refresh("Movie/Matrix", "poster")).toBe("notfound");
        expect(without.writer.saveQuiet).not.toHaveBeenCalled();
    });

    it("passes nokey through and fills a field it finds", async () => {
        const nokey = await setup({ entries: [matrix()], details: NO_KEY });
        expect(await nokey.service.refresh("Movie/Matrix", "trailer")).toBe("nokey");
        const trailer = await setup({ entries: [matrix()], details: found({ ...noDetails, trailerUrl: "https://www.youtube.com/watch?v=x" }) });
        expect(await trailer.service.refresh("Movie/Matrix", "trailer")).toBe("found");
        expect(trailer.cache.get("imdb:tt0133093")?.trailer).toBe("https://www.youtube.com/watch?v=x");
    });

    it("keeps the side of the credits the answer lacks", async () => {
        const { service, cache } = await setup({
            entries: [matrix()],
            cached: { director: ["Lana Wachowski"], cast: ["Keanu Reeves"] },
            details: found({ ...noDetails, cast: ["Carrie-Anne Moss"] }),
        });
        expect(await service.refresh("Movie/Matrix", "credits")).toBe("found");
        expect(cache.get("imdb:tt0133093")).toMatchObject({ director: ["Lana Wachowski"], cast: ["Carrie-Anne Moss"] });
    });

    it("puts what was added into the cache, with the rating's time", async () => {
        const details = found({ ...noDetails, studio: ["Warner"], ratings: [{ kind: "imdb" as const, value: 8.7, votes: 2 }] });
        const { service, cache, clock } = await setup({ entries: [matrix()], details });
        if (details.status !== "found") throw new Error("fixture");
        await service.adopt("Movie/Matrix", details.value);
        expect(cache.get("imdb:tt0133093")).toMatchObject({ studio: ["Warner"], ratingsAt: clock.now, ratings: [{ kind: "imdb", value: 8.7 }] });
        expect(cache.due("imdb:tt0133093", "rating")).toBe(false);
        expect(cache.due("imdb:tt0133093", "credits")).toBe(false);
        await service.adopt("Movie/Gone", details.value);
    });

    it("holds the seasons a title was added with for 30 days", async () => {
        const dark = series([{ name: "Season 1", episodes: 52 }], { imdbId: "tt5753856" });
        const seasons = [{ number: 1, name: "Season 1", episodes: 10, releaseDate: "2017-12-01" }, { number: 2, name: "Season 2", episodes: 8, releaseDate: "" }];
        const { service, cache, clock } = await setup({ entries: [dark] });
        await service.adopt(dark.id, { ...noDetails, kind: "series", seasons });
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("ok");
        expect(cache.due("imdb:tt5753856", "seasons")).toBe(false);
        expect(cache.due("imdb:tt5753856", "seasonDates")).toBe(false);
        clock.now += 31 * DAY;
        expect(cache.due("imdb:tt5753856", "seasons")).toBe(true);
    });

    it("records no season check when a film or a title without seasons is added", async () => {
        const { service, cache } = await setup({ entries: [matrix(), series([], { imdbId: "tt5753856" })] });
        await service.adopt("Movie/Matrix", { ...noDetails, seasons: [{ number: 1, name: "Season 1", episodes: 1, releaseDate: "" }] });
        await service.adopt("Series/Dark", noDetails);
        expect(cache.lastResult("imdb:tt0133093", "seasons")).toBeUndefined();
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBeUndefined();
    });

    it("records a film's missing studio as nokey without a TMDB key", async () => {
        const { service, cache, settled } = await setup({ entries: [matrix()], details: found(noDetails) });
        service.refreshDue("Movie/Matrix");
        await settled();
        expect(cache.due("imdb:tt0133093", "studio")).toBe(false);
        await cache.resetNoKey();
        expect(cache.due("imdb:tt0133093", "studio")).toBe(true);
    });

    it("fetches only due fields when the detail opens, fills an empty cover and the ids", async () => {
        const details = found({ ...noDetails, tmdbId: 603, posterUrl: "https://api.example/p.jpg", director: ["Lana Wachowski"], studio: ["Warner"], trailerUrl: "https://www.youtube.com/watch?v=x", ratings: [{ kind: "imdb" as const, value: 8.7, votes: 0 }] });
        const { service, gateway, note, cache, settled } = await setup({ entries: [matrix()], details, tmdbKey: true });
        service.refreshDue("Movie/Matrix");
        service.refreshDue("Movie/Matrix");
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
        expect(gateway.details).toHaveBeenCalledWith("movie", { imdbId: "tt0133093", tmdbId: 0, malId: 0 });
        expect(note("Movie/Matrix")).toMatchObject({ cover: "https://api.example/p.jpg", tmdbId: 603, imdbId: "tt0133093", name: "The Matrix" });
        expect(cache.get("imdb:tt0133093")).toMatchObject({ director: ["Lana Wachowski"], studio: ["Warner"] });
        service.refreshDue("Movie/Matrix");
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
    });

    it("retries a field soon when its source failed, instead of recording a miss", async () => {
        const details = found({ ...noDetails, source: "cinemeta" as const, cast: ["Keanu Reeves"], failed: ["tmdb" as const, "omdb" as const] });
        const { service, cache, clock } = await setup({ entries: [matrix()], details, tmdbKey: true });
        expect(await service.refreshEntry("Movie/Matrix")).toBe("done");
        expect(cache.due("imdb:tt0133093", "credits")).toBe(false);
        clock.now += 61 * 60_000;
        for (const field of ["studio", "trailer", "rating", "poster"] as const) expect(cache.due("imdb:tt0133093", field)).toBe(true);
    });

    it("keeps the fuller rating and its time when a rating source failed", async () => {
        const held = [{ kind: "imdb" as const, value: 8.7, votes: 2_000_000 }, { kind: "rt" as const, value: 83, votes: 0 }];
        const details = found({ ...noDetails, ratings: [{ kind: "imdb" as const, value: 8.6, votes: 0 }], failed: ["omdb" as const] });
        const { service, cache, clock } = await setup({ entries: [matrix()], cached: { ratings: held, ratingsAt: 5 }, details });
        expect(await service.refresh("Movie/Matrix", "rating")).toBe("notfound");
        expect(cache.get("imdb:tt0133093")).toMatchObject({ ratings: held, ratingsAt: 5 });
        clock.now += 61 * 60_000;
        expect(cache.due("imdb:tt0133093", "rating")).toBe(true);
    });

    it("keeps a rating kind the answer lacks", async () => {
        const held = [{ kind: "imdb" as const, value: 8.7, votes: 9 }, { kind: "rt" as const, value: 83, votes: 0 }];
        const details = found({ ...noDetails, ratings: [{ kind: "imdb" as const, value: 8.8, votes: 10 }] });
        const { service, cache, clock } = await setup({ entries: [matrix()], cached: { ratings: held, ratingsAt: 5 }, details });
        expect(await service.refresh("Movie/Matrix", "rating")).toBe("found");
        expect(cache.get("imdb:tt0133093")).toMatchObject({ ratings: [{ kind: "imdb", value: 8.8, votes: 10 }, held[1]], ratingsAt: clock.now });
    });

    it("saves the device cache once for a failed fetch of several fields", async () => {
        const { service, writes } = await setup({ entries: [matrix()], details: FAILED });
        expect(await service.refreshEntry("Movie/Matrix")).toBe("failed");
        expect(writes).toHaveBeenCalledTimes(1);
    });

    it("leaves the note's seasons alone when a source failed, and fills a note without seasons", async () => {
        const seasons = [{ number: 1, name: "Season 1", episodes: 8, releaseDate: "" }, { number: 2, name: "Season 2", episodes: 6, releaseDate: "" }];
        const details = found({ ...noDetails, seasons, failed: ["tmdb" as const] });
        const named = series([{ name: "Stranger Things 2", episodes: 9 }], { imdbId: "tt1" });
        const empty = series([], { id: "Series/Empty", imdbId: "tt2" });
        const { service, note } = await setup({ entries: [named, empty], details });
        await service.refreshEntry(named.id);
        await service.refreshEntry(empty.id);
        expect(note(named.id)?.seasons.map((s) => s.name)).toEqual(["Stranger Things 2"]);
        expect(note(empty.id)?.seasons.map((s) => s.name)).toEqual(["Season 1", "Season 2"]);
    });

    it("queues a cover only while it is empty and due", async () => {
        const details = found({ ...noDetails, posterUrl: "https://api.example/p.jpg" });
        const { service, gateway, note, settled } = await setup({ entries: [matrix(), matrix({ id: "Movie/Set", cover: "x" })], details });
        service.queueCover("Movie/Set");
        service.queueCover("Movie/Matrix");
        await settled();
        expect(note("Movie/Matrix")?.cover).toBe("https://api.example/p.jpg");
        service.queueCover("Movie/Matrix");
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
    });

    it("merges seasons on a full refresh and never lowers a count", async () => {
        const kept = series([{ episodes: 10, watched: [1, 2] }], { imdbId: "tt1" });
        const details = found({ ...noDetails, posterUrl: "https://api.example/p.jpg", seasons: [{ number: 1, name: "Season 1", episodes: 8, releaseDate: "" }, { number: 2, name: "Season 2", episodes: 6, releaseDate: "" }] });
        const { service, note } = await setup({ entries: [kept], details });
        expect(await service.refreshEntry(kept.id)).toBe("done");
        expect(note(kept.id)?.seasons.map((s) => [s.name, s.episodes, s.watched])).toEqual([["Season 1", 10, [1, 2]], ["Season 2", 6, []]]);
        expect(note(kept.id)?.cover).toBe("https://api.example/p.jpg");
    });

    it("reports a full refresh whose note write failed", async () => {
        const { service } = await setup({ entries: [matrix()], details: found({ ...noDetails, posterUrl: "https://api.example/p.jpg" }), saveFails: true });
        expect(await service.refreshEntry("Movie/Matrix")).toBe("unsaved");
    });

    it("says why a full refresh found nothing: no answer, or no key", async () => {
        const none = await setup({ entries: [matrix()], details: NOT_FOUND });
        expect(await none.service.refreshEntry("Movie/Matrix")).toBe("notfound");
        const nokey = await setup({ entries: [matrix()], details: NO_KEY });
        expect(await nokey.service.refreshEntry("Movie/Matrix")).toBe("nokey");
    });

    it("logs a background task that throws and lets the next one run", async () => {
        const { service, gateway, settled } = await setup({ entries: [matrix()] });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        gateway.details.mockImplementationOnce(() => Promise.reject(new Error("boom")));
        service.queueCover("Movie/Matrix");
        await settled().catch(() => undefined);
        await vi.waitFor(() => expect(error).toHaveBeenCalled());
        service.queueCover("Movie/Matrix");
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(2);
        error.mockRestore();
    });
});

describe("refreshDue and seasons", () => {
    const season = { number: 1, name: "Season 1", episodes: 10, releaseDate: "2017-12-01" };

    it("merges the parts of a broken-off anime chain and asks again in an hour", async () => {
        const misfit = series([{ episodes: 13, watched: [1] }], { id: "Anime/Misfit", type: "Anime", malId: 40496 });
        const parts = [
            { number: 1, name: "Season 1", episodes: 13, releaseDate: "", malId: 40496 },
            { number: 2, name: "Season 2", episodes: 12, releaseDate: "", malId: 48417 },
        ];
        const { service, cache, clock, note, gateway, settled } = await setup({
            entries: [misfit],
            details: found({ ...noDetails, kind: "anime", malId: 40496, seasons: parts, partialSeasons: true }),
        });
        expect(await service.refreshEntry(misfit.id)).toBe("done");
        expect(note(misfit.id)?.seasons.map((s) => [s.malId, s.watched])).toEqual([[40496, [1]], [48417, []]]);
        service.refreshDue(misfit.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 61 * 60_000;
        expect(cache.due("mal:40496", "seasons")).toBe(true);
        service.refreshDue(misfit.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(2);
    });

    it("does not ask again on open for the seasons of a note whose chain came complete", async () => {
        const misfit = series([{ episodes: 13, malId: 40496 }], { id: "Anime/Misfit", type: "Anime", malId: 40496, cover: "c.jpg" });
        const parts = [{ number: 1, name: "Season 1", episodes: 13, releaseDate: "", malId: 40496 }];
        const { service, clock, gateway, settled } = await setup({ entries: [misfit], details: found({ ...noDetails, kind: "anime", malId: 40496, seasons: parts }) });
        expect(await service.refreshEntry(misfit.id)).toBe("done");
        clock.now += 61 * 60_000;
        service.refreshDue(misfit.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
    });

    it("fetches the seasons of a series that has none, additively, in one lookup", async () => {
        const dark = series([], { imdbId: "tt5753856" });
        const { service, gateway, note, settled } = await setup({ entries: [dark], details: found({ ...noDetails, seasons: [season] }) });
        service.refreshDue(dark.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
        expect(note(dark.id)?.seasons).toEqual([{ name: "Season 1", episodes: 10, watched: [], skipped: [], releaseDate: "2017-12-01", malId: 0 }]);
    });

    it("does not ask again once the seasons were asked for", async () => {
        const dark = series([], { imdbId: "tt5753856" });
        const { service, gateway, settled } = await setup({ entries: [dark], details: found({ ...noDetails, seasons: [season] }) });
        service.refreshDue(dark.id);
        await settled();
        service.refreshDue(dark.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
    });

    describe("a season the user deleted", () => {
        const at = (n: number, releaseDate = `201${n}-01-01`) => ({ number: n, name: `Season ${n}`, episodes: 10, releaseDate });
        const answer = found({ ...noDetails, seasons: [at(1), at(2), at(3), at(4)] });
        // Season 2 was deleted from the note; Season 3 has no date yet
        const trimmed = () => series([{ name: "Season 1", releaseDate: "2011-01-01" }, { name: "Season 3", releaseDate: "" }], { imdbId: "tt1", cover: "c.jpg" });

        it("stays deleted on open: only later seasons are appended and empty dates filled", async () => {
            const { service, cache, clock, note, settled } = await setup({ entries: [trimmed()], details: answer });
            await cache.recordCheck("imdb:tt1", "seasons", "ok");
            clock.now += 31 * DAY;
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => [s.name, s.releaseDate])).toEqual([
                ["Season 1", "2011-01-01"],
                ["Season 3", "2013-01-01"],
                ["Season 4", "2014-01-01"],
            ]);
        });

        it("comes back on an explicit reload", async () => {
            const { service, note } = await setup({ entries: [trimmed()], details: answer });
            await service.refreshEntry("Series/Dark");
            expect(note("Series/Dark")?.seasons.map((s) => s.name)).toEqual(["Season 1", "Season 3", "Season 2", "Season 4"]);
        });
    });

    describe("a note whose seasons the sources never confirmed", () => {
        const five = [1, 2, 3, 4, 5].map((n) => ({ number: n, name: `Season ${n}`, episodes: 10, releaseDate: `201${n}-01-01` }));
        // the add form wrote the user's total as one season
        const own = () => series([{ name: "Season 1", episodes: 52 }], { imdbId: "tt1", cover: "c.jpg" });

        it("appends no source season on open, it only fills empty fields", async () => {
            const { service, note, settled } = await setup({ entries: [own()], details: found({ ...noDetails, seasons: five }) });
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => [s.name, s.episodes, s.releaseDate])).toEqual([["Season 1", 52, "2011-01-01"]]);
        });

        it("appends none after a transient check either", async () => {
            const { service, cache, clock, note, settled } = await setup({ entries: [own()], details: found({ ...noDetails, seasons: five }) });
            await cache.recordCheck("imdb:tt1", "seasons", "transient");
            clock.now += 61 * 60_000;
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => s.name)).toEqual(["Season 1"]);
        });

        it("appends none to a season holding more episodes than the source's, also after an ok check", async () => {
            const { service, cache, clock, note, settled } = await setup({ entries: [own()], details: found({ ...noDetails, seasons: five }) });
            await cache.recordCheck("imdb:tt1", "seasons", "ok");
            clock.now += 31 * DAY;
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => [s.name, s.episodes])).toEqual([["Season 1", 52]]);
        });

        it("appends a new season to a note whose seasons fit the source's after an ok check", async () => {
            const fits = series([{ name: "Season 1", episodes: 10 }], { imdbId: "tt1", cover: "c.jpg" });
            const { service, cache, clock, note, settled } = await setup({ entries: [fits], details: found({ ...noDetails, seasons: five.slice(0, 2) }) });
            await cache.recordCheck("imdb:tt1", "seasons", "ok");
            clock.now += 31 * DAY;
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => s.name)).toEqual(["Season 1", "Season 2"]);
        });

        it("still gives a note without seasons all of the source's", async () => {
            const { service, note, settled } = await setup({ entries: [series([], { imdbId: "tt1", cover: "c.jpg" })], details: found({ ...noDetails, seasons: five }) });
            service.refreshDue("Series/Dark");
            await settled();
            expect(note("Series/Dark")?.seasons.map((s) => s.name)).toEqual(["Season 1", "Season 2", "Season 3", "Season 4", "Season 5"]);
        });
    });

    it("appends the rest of a broken-off anime chain on open, its seasons carry MAL IDs", async () => {
        const misfit = series([{ episodes: 13, malId: 40496 }], { id: "Anime/Misfit", type: "Anime", malId: 40496, cover: "c.jpg" });
        const part = (number: number, malId: number) => ({ number, name: `Season ${number}`, episodes: 13, releaseDate: "", malId });
        const { service, cache, clock, note, settled } = await setup({ entries: [misfit], details: found({ ...noDetails, kind: "anime", malId: 40496, seasons: [part(1, 40496), part(2, 48417)] }) });
        await cache.recordCheck("mal:40496", "seasons", "transient");
        clock.now += 61 * 60_000;
        service.refreshDue(misfit.id);
        await settled();
        expect(note(misfit.id)?.seasons.map((s) => s.malId)).toEqual([40496, 48417]);
    });

    it("only grows the seasons of a series that has some, keeping what was watched", async () => {
        const kept = series([{ episodes: 10, watched: [1] }], { id: "Series/Kept", imdbId: "tt1" });
        const { service, note, settled } = await setup({ entries: [kept], details: found({ ...noDetails, seasons: [{ ...season, episodes: 12 }] }) });
        service.refreshDue(kept.id);
        await settled();
        expect(note(kept.id)?.seasons[0]).toMatchObject({ episodes: 12, watched: [1] });
    });
});

describe("honest season checks", () => {
    const dated = { number: 1, name: "Season 1", episodes: 10, releaseDate: "2017-12-01" };
    const undated = { number: 2, name: "Season 2", episodes: 8, releaseDate: "" };
    const dark = () => series([], { imdbId: "tt5753856", cover: "c.jpg" });
    const gapsOf = (entry: WatchEntry, cache: SourceCache) => watchGaps(entry, { lastResult: (k, f) => cache.lastResult(k, f) }, { tmdb: true });

    it("records a series answer without seasons as not found for the seasons", async () => {
        const { service, cache, note } = await setup({ entries: [dark()], details: found(noDetails) });
        expect(await service.refreshEntry("Series/Dark")).toBe("done");
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("notfound");
        expect(cache.lastResult("imdb:tt5753856", "seasonDates")).toBeUndefined();
        const totals = gapsOf(note("Series/Dark") as WatchEntry, cache).find((g) => g.gap === "totals");
        expect(totals?.category).toBe("elsewhere");
    });

    it("does not ask again on open for a series whose sources have no seasons", async () => {
        const { service, gateway, settled } = await setup({ entries: [dark()], details: found(noDetails) });
        service.refreshDue("Series/Dark");
        await settled();
        service.refreshDue("Series/Dark");
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
    });

    it("records the seasons as transient, not ok, when a failed source kept them out of the note", async () => {
        const answer = found({ ...noDetails, seasons: [dated], failed: ["tmdb" as const] });
        const { service, cache, note, writer, gateway } = await setup({ entries: [dark()] });
        // the user adds a season while the sources are asked: the answer no longer merges into the note
        gateway.details.mockImplementation(async () => {
            const before = note("Series/Dark") as WatchEntry;
            await writer.saveQuiet(before, { ...before, seasons: series([{ name: "Mine", episodes: 3 }]).seasons });
            return answer;
        });
        expect(await service.refreshEntry("Series/Dark")).toBe("done");
        expect(note("Series/Dark")?.seasons.map((s) => s.name)).toEqual(["Mine"]);
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("transient");
    });

    it("records dates as notfound when an earlier season has none, transient when a source failed", async () => {
        const answer = { ...noDetails, seasons: [{ ...dated, releaseDate: "" }, undated] };
        const a = await setup({ entries: [dark()], details: found(answer) });
        await a.service.refreshEntry("Series/Dark");
        expect(a.cache.lastResult("imdb:tt5753856", "seasons")).toBe("ok");
        expect(a.cache.lastResult("imdb:tt5753856", "seasonDates")).toBe("notfound");
        const b = await setup({ entries: [dark()], details: found({ ...answer, failed: ["tmdb" as const] }) });
        await b.service.refreshEntry("Series/Dark");
        expect(b.cache.lastResult("imdb:tt5753856", "seasonDates")).toBe("transient");
    });

    it("takes the lead source's seasons when only a lower-ranked source failed", async () => {
        const entry = series([{ name: "Season 1", releaseDate: "" }, { name: "Season 2" }], { imdbId: "tt5753856", cover: "c.jpg" });
        const answer = found({ ...noDetails, kind: "series" as const, seasons: [dated, { ...undated, releaseDate: "2019-06-21" }], failed: ["omdb" as const] });
        const { service, cache, note } = await setup({ entries: [entry], details: answer });
        expect(await service.refreshEntry(entry.id)).toBe("done");
        expect(note(entry.id)?.seasons[0]?.releaseDate).toBe("2017-12-01");
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("ok");
    });

    it("keeps the note's seasons when a source ranked above the seasons' one failed", async () => {
        const entry = series([{ name: "Season 1", releaseDate: "" }], { imdbId: "tt5753856", cover: "c.jpg" });
        const lead = found({ ...noDetails, source: "cinemeta" as const, kind: "series" as const, seasons: [dated, undated], failed: ["tmdb" as const] });
        const below = found({ ...noDetails, kind: "series" as const, seasons: [dated, undated], seasonsSource: "omdb" as const, failed: ["cinemeta" as const] });
        for (const details of [lead, below]) {
            const { service, cache, note } = await setup({ entries: [entry], details });
            await service.refreshEntry(entry.id);
            expect(note(entry.id)?.seasons.map((s) => [s.name, s.releaseDate])).toEqual([["Season 1", ""]]);
            expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("transient");
        }
    });

    it("records dates as ok when only the last season lacks one", async () => {
        const { service, cache } = await setup({ entries: [dark()], details: found({ ...noDetails, seasons: [dated, undated] }) });
        await service.refreshEntry("Series/Dark");
        expect(cache.lastResult("imdb:tt5753856", "seasonDates")).toBe("ok");
    });

    it("asks the seasons again after 30 days, not after 10", async () => {
        const entry = series([{ episodes: 10 }], { imdbId: "tt5753856", cover: "c.jpg" });
        const full = { ...noDetails, seasons: [dated], director: ["D"], cast: ["C"], studio: ["S"], trailerUrl: "https://t.example/1", ratings: [{ kind: "imdb" as const, value: 8, votes: 1 }] };
        const { service, clock, gateway, settled } = await setup({ entries: [entry], details: found(full) });
        await service.refreshEntry(entry.id);
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 10 * DAY;
        service.refreshDue(entry.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 21 * DAY;
        service.refreshDue(entry.id);
        await settled();
        expect(gateway.details).toHaveBeenCalledTimes(2);
    });

    it("keeps the seasons and records transient when the refresh after 30 days finds the sources offline", async () => {
        const entry = series([{ episodes: 10 }], { imdbId: "tt5753856", cover: "c.jpg" });
        const { service, clock, gateway, cache, note, settled } = await setup({ entries: [entry], details: found({ ...noDetails, seasons: [dated] }) });
        await service.refreshEntry(entry.id);
        const before = note(entry.id);
        gateway.details.mockResolvedValue(FAILED);
        clock.now += 31 * DAY;
        service.refreshDue(entry.id);
        await settled();
        expect(note(entry.id)).toBe(before);
        expect(cache.lastResult("imdb:tt5753856", "seasons")).toBe("transient");
        expect(cache.lastResult("imdb:tt5753856", "seasonDates")).toBe("transient");
    });
});
