import { describe, expect, it, vi } from "vitest";
import { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { ComicSource } from "../../../shared/api/comicTypes";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { LocalStore } from "../../../shared/storage/LocalStore";
import { fakeComic } from "../domain/entryFakes";
import { comicGaps } from "../domain/gaps";
import type { ComicEntry } from "../domain/model";
import { emptyComicSourceData, type ComicSourceData } from "../domain/sourceData";
import type { ComicAnswer } from "./ComicGateway";
import { ComicRefreshService } from "./ComicRefreshService";
import { ComicSourceCache } from "./ComicSourceCache";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

const answer = (part: Partial<ComicSourceData>, failed: ComicSource[] = []): LookupResult<ComicAnswer> =>
    found({ ...emptyComicSourceData(), ...part, failed });

/** Runs a background task at once. */
const atOnce = { enqueue: <T,>(task: () => Promise<T>): Promise<T> => task(), stop: vi.fn() };

function refreshFor(entry: ComicEntry, data: Partial<ComicSourceData> | LookupResult<ComicAnswer>, opts: { queue?: typeof atOnce | ApiCheckQueue } = {}) {
    let file: unknown;
    const store = new LocalStore({ loadData: () => Promise.resolve(file), saveData: (d) => { file = d; return Promise.resolve(); } });
    const clock = { now: 1_000 * DAY };
    const cache = new ComicSourceCache(store, () => clock.now);
    const notes = new Map([[entry.id, entry]]);
    const order: string[] = [];
    const writer = {
        flush: vi.fn(() => {
            order.push("flush");
            return Promise.resolve();
        }),
        saveQuiet: vi.fn((before: ComicEntry, after: ComicEntry) => {
            order.push("saveQuiet");
            notes.set(after.id, after);
            return Promise.resolve({ id: before.id, ok: true });
        }),
    };
    const result = "status" in data ? data : answer(data);
    const gateway = { details: vi.fn((): Promise<LookupResult<ComicAnswer>> => Promise.resolve(result)) };
    const service = new ComicRefreshService({ get: (id) => notes.get(id) }, writer, cache, gateway, opts.queue ?? atOnce);
    return { service, writer, gateway, cache, order, clock, note: () => notes.get(entry.id) };
}

describe("ComicRefreshService.refreshEntry", () => {
    it("a refresh writes pending clicks first, never lowers a total and does not stamp Date Modified", async () => {
        const { service, writer, order } = refreshFor(fakeComic({ id: "Comics/A", malId: 1, totalChapters: 100, cover: "" }), { totalChapters: 80, coverUrl: "https://c/x.jpg" });
        expect(await service.refreshEntry("Comics/A")).toBe("done");
        expect(order).toEqual(["flush", "saveQuiet"]);
        expect(writer.saveQuiet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ totalChapters: 100, cover: "https://c/x.jpg" }));
    });

    it("an entry without an id is not looked up", async () => {
        const { service, gateway } = refreshFor(fakeComic({ id: "Comics/B" }), {});
        expect(await service.refreshEntry("Comics/B")).toBe("noid");
        expect(gateway.details).not.toHaveBeenCalled();
    });

    it("asks with the ids the link derives and writes them as properties", async () => {
        const { service, gateway, note } = refreshFor(fakeComic({ id: "Comics/C", url: "https://www.wikidata.org/wiki/Q42" }), { author: ["Adams"] });
        expect(await service.refreshEntry("Comics/C")).toBe("done");
        expect(gateway.details).toHaveBeenCalledWith({ malId: 0, comicVineId: 0, wikidataId: "Q42" });
        expect(note()?.wikidataId).toBe("Q42");
    });

    it("keeps a set cover, adds missing volumes in volume mode and keeps the cache's held values", async () => {
        const volumes = [{ name: "Volume 1", read: true, releaseDate: "" }];
        const { service, cache, note } = refreshFor(fakeComic({ id: "Comics/D", malId: 4, cover: "https://old.jpg", volumes }), { coverUrl: "https://new.jpg", totalVolumes: 2, publisher: "" });
        await cache.patch("mal-manga:4", { publisher: "Shueisha" });
        expect(await service.refreshEntry("Comics/D")).toBe("done");
        expect(note()?.cover).toBe("https://old.jpg");
        expect(note()?.volumes.map((v) => [v.name, v.read])).toEqual([["Volume 1", true], ["Volume 2", false]]);
        expect(cache.get("mal-manga:4")?.publisher).toBe("Shueisha");
    });

    it("writes nothing when nothing changes, and fails when the note cannot be saved", async () => {
        const quiet = refreshFor(fakeComic({ id: "Comics/E", malId: 5, cover: "https://c.jpg" }), { author: ["X"] });
        expect(await quiet.service.refreshEntry("Comics/E")).toBe("done");
        expect(quiet.writer.saveQuiet).not.toHaveBeenCalled();
        expect(quiet.cache.get("mal-manga:5")?.author).toEqual(["X"]);
        const broken = refreshFor(fakeComic({ id: "Comics/F", malId: 6 }), { coverUrl: "https://c.jpg" });
        broken.writer.saveQuiet.mockResolvedValue({ id: "Comics/F", ok: false });
        expect(await broken.service.refreshEntry("Comics/F")).toBe("unsaved");
    });

    it("says why a refresh found nothing: no answer, or no key", async () => {
        expect(await refreshFor(fakeComic({ id: "Comics/N", malId: 8 }), NOT_FOUND).service.refreshEntry("Comics/N")).toBe("notfound");
        expect(await refreshFor(fakeComic({ id: "Comics/K", malId: 9 }), NO_KEY).service.refreshEntry("Comics/K")).toBe("nokey");
    });

    it("records a failed lookup as transient: due again after an hour", async () => {
        const { service, cache, clock } = refreshFor(fakeComic({ id: "Comics/G", malId: 7 }), FAILED);
        expect(await service.refreshEntry("Comics/G")).toBe("failed");
        expect(cache.due("mal-manga:7", "details")).toBe(false);
        clock.now += HOUR;
        expect(cache.due("mal-manga:7", "details")).toBe(true);
    });
});

describe("ComicRefreshService totals", () => {
    const gapOf = (cache: ComicSourceCache, entry: ComicEntry) =>
        comicGaps(entry, { lastResult: (k, f) => cache.lastResult(k, f) }, { comicvine: true }).find((g) => g.gap === "totals");

    it("an answer without totals is a done refresh that records totals as notfound", async () => {
        const entry = fakeComic({ id: "Comics/T1", malId: 31, cover: "https://c.jpg" });
        const { service, cache, note } = refreshFor(entry, { author: ["A"] });
        expect(await service.refreshEntry("Comics/T1")).toBe("done");
        expect(cache.lastResult("mal-manga:31", "totals")).toBe("notfound");
        expect(gapOf(cache, note() ?? entry)?.category).toBe("elsewhere");
    });

    it("an answer with a chapter total records totals as ok; a failed source records transient", async () => {
        const ok = refreshFor(fakeComic({ id: "Comics/T2", malId: 32 }), { totalChapters: 40 });
        await ok.service.refreshEntry("Comics/T2");
        expect(ok.cache.lastResult("mal-manga:32", "totals")).toBe("ok");
        const failed = refreshFor(fakeComic({ id: "Comics/T3", malId: 33 }), answer({}, ["comicvine"]));
        await failed.service.refreshEntry("Comics/T3");
        expect(failed.cache.lastResult("mal-manga:33", "totals")).toBe("transient");
    });

    it("refreshEntry records the cover check too", async () => {
        const { service, cache } = refreshFor(fakeComic({ id: "Comics/T4", malId: 34 }), { coverUrl: "https://c/4.jpg" });
        await service.refreshEntry("Comics/T4");
        expect(cache.lastResult("mal-manga:34", "cover")).toBe("ok");
    });

    it("a cover-only fetch leaves the totals check alone", async () => {
        const { service, cache, note } = refreshFor(fakeComic({ id: "Comics/T5", malId: 35 }), { coverUrl: "https://c/5.jpg" });
        service.queueCover("Comics/T5");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c/5.jpg"));
        expect(cache.lastResult("mal-manga:35", "totals")).toBeUndefined();
    });

    it("found details are due again after 30 days, not after 10", async () => {
        const entry = fakeComic({ id: "Comics/T6", malId: 36, cover: "https://c.jpg", totalChapters: 5 });
        const { service, gateway, cache, clock } = refreshFor(entry, { author: ["A"] });
        await service.refreshEntry("Comics/T6");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 10 * DAY;
        service.refreshDue("Comics/T6");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 21 * DAY;
        expect(cache.due("mal-manga:36", "details")).toBe(true);
        service.refreshDue("Comics/T6");
        await vi.waitFor(() => expect(gateway.details).toHaveBeenCalledTimes(2));
    });
});

describe("ComicRefreshService.refreshCover", () => {
    it("replaces a set cover, which refreshEntry does not", async () => {
        const comic = fakeComic({ id: "Comics/H", malId: 8, cover: "https://old.jpg" });
        const entry = refreshFor(comic, { coverUrl: "https://new.jpg" });
        await entry.service.refreshEntry("Comics/H");
        expect(entry.note()?.cover).toBe("https://old.jpg");
        const card = refreshFor(comic, { coverUrl: "https://new.jpg" });
        expect(await card.service.refreshCover("Comics/H")).toBe("found");
        expect(card.note()?.cover).toBe("https://new.jpg");
        expect(card.order).toEqual(["flush", "saveQuiet"]);
    });

    it("says what went wrong: no id, no cover, a failed or keyless lookup", async () => {
        expect(await refreshFor(fakeComic({ id: "Comics/I" }), {}).service.refreshCover("Comics/I")).toBe("noid");
        const none = refreshFor(fakeComic({ id: "Comics/J", malId: 9 }), {});
        expect(await none.service.refreshCover("Comics/J")).toBe("notfound");
        expect(none.cache.due("mal-manga:9", "cover")).toBe(false);
        const down = refreshFor(fakeComic({ id: "Comics/K", malId: 10 }), answer({}, ["tenrai"]));
        expect(await down.service.refreshCover("Comics/K")).toBe("notfound");
        down.clock.now += HOUR;
        expect(down.cache.due("mal-manga:10", "cover")).toBe(true);
        expect(await refreshFor(fakeComic({ id: "Comics/L", comicVineId: 3 }), NO_KEY).service.refreshCover("Comics/L")).toBe("nokey");
        expect(await refreshFor(fakeComic({ id: "Comics/M", malId: 11 }), FAILED).service.refreshCover("Comics/M")).toBe("failed");
        const unsaved = refreshFor(fakeComic({ id: "Comics/N", malId: 12 }), { coverUrl: "https://c.jpg" });
        unsaved.writer.saveQuiet.mockResolvedValue({ id: "Comics/N", ok: false });
        expect(await unsaved.service.refreshCover("Comics/N")).toBe("failed");
    });
});

describe("ComicRefreshService background", () => {
    it("a fetch for the cover alone writes the cover and leaves totals and volumes", async () => {
        const entry = fakeComic({ id: "Comics/W", malId: 21, totalChapters: 10, volumes: [{ name: "Volume 1", read: false, releaseDate: "" }] });
        const { service, note } = refreshFor(entry, { coverUrl: "https://c/w.jpg", totalChapters: 99, totalVolumes: 18 });
        service.queueCover("Comics/W");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c/w.jpg"));
        expect(note()).toMatchObject({ totalChapters: 10, volumes: entry.volumes });
    });

    it("queues a cover only for a card with an id and no cover, and not again before it is due", async () => {
        const { service, gateway, cache, clock } = refreshFor(fakeComic({ id: "Comics/O", malId: 13 }), NOT_FOUND);
        service.queueCover("Comics/O");
        await vi.waitFor(() => expect(gateway.details).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(cache.due("mal-manga:13", "cover")).toBe(false));
        await new Promise((resolve) => setTimeout(resolve, 0));
        service.queueCover("Comics/O");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 7 * DAY;
        service.queueCover("Comics/O");
        expect(gateway.details).toHaveBeenCalledTimes(2);
        const covered = refreshFor(fakeComic({ id: "Comics/P", malId: 14, cover: "https://c.jpg" }), {});
        covered.service.queueCover("Comics/P");
        refreshFor(fakeComic({ id: "Comics/Q" }), {}).service.queueCover("Comics/Q");
        expect(covered.gateway.details).not.toHaveBeenCalled();
    });

    it("fetches what is due when the detail opens: the details, and the cover when the note has none", async () => {
        const { service, gateway, cache, note } = refreshFor(fakeComic({ id: "Comics/R", malId: 15 }), { coverUrl: "https://c.jpg", author: ["A"] });
        service.refreshDue("Comics/R");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c.jpg"));
        await vi.waitFor(() => expect(cache.due("mal-manga:15", "details")).toBe(false));
        service.refreshDue("Comics/R");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        refreshFor(fakeComic({ id: "Comics/S" }), {}).service.refreshDue("Comics/S");
    });

    it("on open, without a lock, grows the volumes to the source's count and raises the chapter total", async () => {
        const vol = (n: number) => ({ name: `Volume ${n}`, read: false, releaseDate: "" });
        const open = refreshFor(fakeComic({ id: "Comics/T", malId: 16, cover: "https://c.jpg", totalChapters: 10, volumes: [vol(1), vol(3)] }), { totalVolumes: 4, totalChapters: 40 });
        open.service.refreshDue("Comics/T");
        await vi.waitFor(() => expect(open.cache.due("mal-manga:16", "details")).toBe(false));
        expect(open.note()?.volumes.map((v) => v.name)).toEqual(["Volume 1", "Volume 3", "Volume 4", "Volume 5"]);
        expect(open.note()?.totalChapters).toBe(40);
    });

    it("with a lock, neither open nor refreshEntry change volumes or chapter total, and totals are not asked", async () => {
        const vol = (n: number) => ({ name: `Volume ${n}`, read: false, releaseDate: "" });
        const locked = refreshFor(fakeComic({ id: "Comics/U", malId: 17, totalsLocked: true, totalChapters: 10, volumes: [vol(1), vol(3)] }), { coverUrl: "https://c.jpg", totalVolumes: 3, totalChapters: 40 });
        locked.service.refreshDue("Comics/U");
        await vi.waitFor(() => expect(locked.cache.due("mal-manga:17", "details")).toBe(false));
        await locked.service.refreshEntry("Comics/U");
        expect(locked.note()).toMatchObject({ cover: "https://c.jpg", totalChapters: 10, volumes: [vol(1), vol(3)] });
        const empty = refreshFor(fakeComic({ id: "Comics/W", malId: 19, cover: "https://c.jpg", totalsLocked: true }), { totalChapters: 40 });
        empty.service.refreshDue("Comics/W");
        await vi.waitFor(() => expect(empty.cache.due("mal-manga:19", "details")).toBe(false));
        expect(empty.note()?.totalChapters).toBe(0);
        expect(empty.cache.lastResult("mal-manga:19", "totals")).toBeUndefined();
    });

    it("drops queued work on stop; a running fetch finishes", async () => {
        const queue = new ApiCheckQueue(1, 0);
        const first = refreshFor(fakeComic({ id: "Comics/T", malId: 16 }), {}, { queue });
        let release = (): void => undefined;
        first.gateway.details.mockImplementation(() => new Promise((resolve) => { release = () => resolve(answer({ author: ["A"] })); }));
        first.service.queueCover("Comics/T");
        first.service.refreshDue("Comics/T");
        await vi.waitFor(() => expect(first.gateway.details).toHaveBeenCalledTimes(1));
        first.service.stop();
        release();
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(first.gateway.details).toHaveBeenCalledTimes(1);
        // the running cover fetch kept its check; the queued details fetch never ran
        expect(first.cache.due("mal-manga:16", "cover")).toBe(false);
        expect(first.cache.get("mal-manga:16")?.author).toEqual([]);
    });
});

describe("ComicRefreshService.adopt", () => {
    it("fills the cache without a lookup and leaves the note as the form saved it", async () => {
        const { service, gateway, cache, note, order } = refreshFor(fakeComic({ id: "Comics/U", malId: 17, cover: "https://mine.jpg", totalChapters: 120 }), {});
        await service.adopt("Comics/U", { ...emptyComicSourceData(), author: ["Oda"], coverUrl: "https://c.jpg", totalChapters: 1100, totalVolumes: 18, publisher: "Shueisha" });
        expect(gateway.details).not.toHaveBeenCalled();
        expect(order).toEqual([]);
        expect(note()).toMatchObject({ cover: "https://mine.jpg", totalChapters: 120, volumes: [] });
        expect(cache.get("mal-manga:17")).toMatchObject({ author: ["Oda"], publisher: "Shueisha" });
        expect(cache.due("mal-manga:17", "details")).toBe(false);
        expect(cache.due("mal-manga:17", "cover")).toBe(false);
    });

    it("does nothing for a comic it cannot find or that has no id", async () => {
        const { service, cache } = refreshFor(fakeComic({ id: "Comics/V" }), {});
        await service.adopt("Comics/V", emptyComicSourceData());
        await service.adopt("Comics/missing", emptyComicSourceData());
        expect(cache.get("mal-manga:0")).toBeUndefined();
    });
});
