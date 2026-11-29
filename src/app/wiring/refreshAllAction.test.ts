import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../test/__mocks__/obsidian";
import { movie, season, series } from "../../modules/watchlist/domain/entryFakes";
import { fakeComic } from "../../modules/comics/domain/entryFakes";
import type { ApiCheckResult } from "../../shared/api/lookup";
import type { EntryRefreshOutcome } from "../../shared/services/refreshAll";
import { fillGapsAction, ownerFillAction, refreshAllAction } from "./refreshAllAction";
import { watchlistBulkOwner } from "./watchlist";
import { comicsBulkOwner } from "./comics";

const app = {} as App;
const noChecks = { lastResult: () => undefined };
const noKey = { hasKey: () => false };
const withId = (n: number) => movie({ id: `Movie/M${n}`, name: `M${n}`, imdbId: `tt${n}` });
const noId = movie({ id: "Movie/None", name: "None" });

const modal = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".modal");
const press = (text: string): void => {
    const btn = Array.from(modal()?.querySelectorAll("button") ?? []).find((b) => b.textContent === text);
    if (!btn) throw new Error(`no button ${text}`);
    btn.click();
};

function setup(entries = [withId(1), withId(2), noId], outcome: (id: string) => Promise<EntryRefreshOutcome> = (id) => Promise.resolve(id === noId.id ? "noid" : "done")) {
    const refreshEntry = vi.fn(outcome);
    const prune = vi.fn(() => Promise.resolve());
    const act = refreshAllAction(app, [watchlistBulkOwner({ list: () => entries }, { refreshEntry }, { ...noChecks, prune }, noKey)]);
    return { act, refreshEntry, prune };
}

afterEach(() => {
    document.body.empty();
    Notice.shown.length = 0;
    Notice.durations.length = 0;
    Notice.all.length = 0;
    vi.restoreAllMocks();
});

describe("refreshAllAction", () => {
    it("says so and asks nothing when no title has a source id", () => {
        const { act, refreshEntry } = setup([noId]);
        act.start();
        expect(modal()).toBeNull();
        expect(Notice.shown).toEqual(["No title has a source id, so there is nothing to refresh."]);
        expect(refreshEntry).not.toHaveBeenCalled();
    });

    it("names the counts, refreshes every entry after a yes and ends with the result", async () => {
        const { act, refreshEntry, prune } = setup();
        act.start();
        expect(modal()?.textContent).toContain("2 titles with a source id");
        expect(modal()?.textContent).toContain("1 without a source id will be skipped.");
        press("Refresh");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 2 refreshed, 0 failed, 1 skipped (no source id)"));
        expect(refreshEntry.mock.calls.map(([id]) => id)).toEqual(["Movie/M1", "Movie/M2", "Movie/None"]);
        expect(prune).toHaveBeenCalledWith(new Set(["imdb:tt1", "imdb:tt2"]));
        const progress = Notice.all.find((n) => n.messageEl.querySelector("button"));
        expect(progress?.hidden).toBe(true);
    });

    it("does nothing after a no", async () => {
        const { act, refreshEntry } = setup();
        act.start();
        press("Cancel");
        await vi.waitFor(() => expect(modal()).toBeNull());
        expect(refreshEntry).not.toHaveBeenCalled();
        expect(Notice.shown).toEqual([]);
    });

    it("starts no second run while one is active, and again after it ended", async () => {
        const release: Array<() => void> = [];
        const { act, refreshEntry } = setup([withId(1)], () => new Promise((resolve) => release.push(() => resolve("done"))));
        act.start();
        act.start();
        expect(document.body.querySelectorAll(".modal")).toHaveLength(1);
        press("Refresh");
        act.start();
        await vi.waitFor(() => expect(refreshEntry).toHaveBeenCalledTimes(1));
        expect(modal()).toBeNull();
        release[0]?.();
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toContain("Done"));
        act.start();
        await vi.waitFor(() => expect(modal()).not.toBeNull());
    });

    it("stops at Cancel between entries and keeps the cache", async () => {
        const release: Array<() => void> = [];
        const { act, refreshEntry, prune } = setup([withId(1), withId(2), withId(3)], () => new Promise((resolve) => release.push(() => resolve("done"))));
        act.start();
        press("Refresh");
        await vi.waitFor(() => expect(refreshEntry).toHaveBeenCalledTimes(1));
        Notice.all.find((n) => n.messageEl.querySelector("button"))?.messageEl.querySelector("button")?.click();
        release[0]?.();
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Cancelled: 1 refreshed, 0 failed, 0 skipped (no source id)"));
        expect(refreshEntry).toHaveBeenCalledTimes(1);
        expect(prune).not.toHaveBeenCalled();
    });

    it("stops after the title in flight once the plugin unloads, without a result notice", async () => {
        let release = (): void => undefined;
        const held = new Promise<EntryRefreshOutcome>((resolve) => { release = () => resolve("done"); });
        const { act, refreshEntry, prune } = setup([withId(1), withId(2)], () => held);
        act.start();
        press("Refresh");
        await vi.waitFor(() => expect(refreshEntry).toHaveBeenCalledTimes(1));
        const shown = Notice.shown.length;
        act.stop();
        release();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(refreshEntry).toHaveBeenCalledTimes(1);
        expect(prune).not.toHaveBeenCalled();
        expect(Notice.shown).toHaveLength(shown);
        act.start();
        expect(modal()).toBeNull();
    });

    it("covers the watchlist and the comics in one run, each refreshed and pruned by its owner", async () => {
        const watchRefresh = vi.fn((_id: string) => Promise.resolve<EntryRefreshOutcome>("done"));
        const comicRefresh = vi.fn((id: string) => Promise.resolve<EntryRefreshOutcome>(id === "Comics/Hand" ? "noid" : "done"));
        const watchPrune = vi.fn((_keep: ReadonlySet<string>) => Promise.resolve());
        const comicPrune = vi.fn((_keep: ReadonlySet<string>) => Promise.resolve());
        const comics = [fakeComic({ id: "Comics/Saga", malId: 3, wikidataId: "Q1" }), fakeComic({ id: "Comics/Hand" })];
        const act = refreshAllAction(app, [
            watchlistBulkOwner({ list: () => [withId(1)] }, { refreshEntry: watchRefresh }, { ...noChecks, prune: watchPrune }, noKey),
            comicsBulkOwner({ list: () => comics }, { refreshEntry: comicRefresh }, { ...noChecks, prune: comicPrune }, noKey),
        ]);
        act.start();
        expect(modal()?.textContent).toContain("2 titles with a source id");
        expect(modal()?.textContent).toContain("1 without a source id will be skipped.");
        press("Refresh");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 2 refreshed, 0 failed, 1 skipped (no source id)"));
        expect(watchRefresh.mock.calls).toEqual([["Movie/M1"]]);
        expect(comicRefresh.mock.calls).toEqual([["Comics/Saga"], ["Comics/Hand"]]);
        expect(watchPrune).toHaveBeenCalledWith(new Set(["imdb:tt1"]));
        expect(comicPrune).toHaveBeenCalledWith(new Set(["mal-manga:3", "wikidata:Q1"]));
    });
});

/** A device cache stand-in: the last check per source key and field, set by the fake refresh. */
function checks() {
    const results = new Map<string, ApiCheckResult>();
    return {
        record: (key: string, field: string, result: ApiCheckResult) => results.set(`${key} ${field}`, result),
        lastResult: (key: string, field: string) => results.get(`${key} ${field}`),
        prune: vi.fn((_keep: ReadonlySet<string>) => Promise.resolve()),
    };
}

/** A series with a cover and an IMDb id but no seasons: one fillable gap, its seasons. */
const bare = (n: number) => series([], { id: `Series/S${n}`, name: `S${n}`, imdbId: `tt${n}`, cover: "c.jpg" });

describe("fillGapsAction", () => {
    it("asks only the titles with fillable gaps, of every owner, counts each gap and does not prune", async () => {
        let watch = [bare(1), bare(2), movie({ id: "Movie/Full", imdbId: "tt9", cover: "c.jpg" })];
        const watchCache = checks();
        watchCache.record("imdb:tt2", "seasons", "notfound");
        const watchRefresh = vi.fn((id: string) => {
            watch = watch.map((e) => (e.id === id ? { ...e, seasons: [season({ releaseDate: "2020-01-01" })] } : e));
            return Promise.resolve<EntryRefreshOutcome>("done");
        });
        const comics = [fakeComic({ id: "Comics/X", malId: 1, totalChapters: 9, cover: "c.jpg" }), fakeComic({ id: "Comics/Y", malId: 2, cover: "c.jpg" })];
        const comicCache = checks();
        const comicRefresh = vi.fn((_id: string) => {
            comicCache.record("mal-manga:2", "totals", "notfound");
            return Promise.resolve<EntryRefreshOutcome>("done");
        });
        const act = fillGapsAction(app, [
            watchlistBulkOwner({ list: () => watch }, { refreshEntry: watchRefresh }, watchCache, noKey),
            comicsBulkOwner({ list: () => comics }, { refreshEntry: comicRefresh }, comicCache, noKey),
        ]);
        act.start();
        expect(modal()?.textContent).toContain("2 titles with missing data");
        press("Fetch");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 1 filled, 1 needs another source. Details under ⓘ in the tab."));
        expect(watchRefresh.mock.calls).toEqual([["Series/S1"]]);
        expect(comicRefresh.mock.calls).toEqual([["Comics/Y"]]);
        expect(watchCache.prune).not.toHaveBeenCalled();
        expect(comicCache.prune).not.toHaveBeenCalled();
    });

    it("reports twelve gaps that all need another source after the run as such, none filled", async () => {
        const watch = Array.from({ length: 12 }, (_, i) => bare(i + 1));
        const cache = checks();
        const refreshEntry = vi.fn((id: string) => {
            cache.record(`imdb:tt${id.slice("Series/S".length)}`, "seasons", "notfound");
            return Promise.resolve<EntryRefreshOutcome>("done");
        });
        const act = fillGapsAction(app, [watchlistBulkOwner({ list: () => watch }, { refreshEntry }, cache, noKey)]);
        act.start();
        press("Fetch");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 0 filled, 12 need another source. Details under ⓘ in the tab."));
        expect(refreshEntry).toHaveBeenCalledTimes(12);
    });

    it("says so and asks nothing when every gap needs another source", () => {
        const cache = checks();
        cache.record("imdb:tt1", "seasons", "notfound");
        const refreshEntry = vi.fn();
        const act = fillGapsAction(app, [watchlistBulkOwner({ list: () => [bare(1)] }, { refreshEntry }, cache, noKey)]);
        act.start();
        expect(modal()).toBeNull();
        expect(Notice.shown).toEqual(["No title lacks data the sources could still fill, so there is nothing to fetch."]);
        expect(refreshEntry).not.toHaveBeenCalled();
    });

    it("ends a cancelled run with the gaps still open", async () => {
        const release: Array<() => void> = [];
        const refreshEntry = vi.fn(() => new Promise<EntryRefreshOutcome>((resolve) => release.push(() => resolve("done"))));
        const act = fillGapsAction(app, [watchlistBulkOwner({ list: () => [bare(1), bare(2)] }, { refreshEntry }, checks(), noKey)]);
        act.start();
        press("Fetch");
        await vi.waitFor(() => expect(refreshEntry).toHaveBeenCalledTimes(1));
        Notice.all.find((n) => n.messageEl.querySelector("button"))?.messageEl.querySelector("button")?.click();
        release[0]?.();
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Cancelled: 0 filled, 2 still open"));
    });

    it("asks nothing after a no", async () => {
        const refreshEntry = vi.fn();
        const act = fillGapsAction(app, [watchlistBulkOwner({ list: () => [bare(1)] }, { refreshEntry }, checks(), noKey)]);
        act.start();
        press("Cancel");
        await vi.waitFor(() => expect(modal()).toBeNull());
        expect(refreshEntry).not.toHaveBeenCalled();
    });
});

describe("ownerFillAction", () => {
    it("runs over the fillable gaps of its owner only", async () => {
        const refreshEntry = vi.fn((_id: string) => Promise.resolve<EntryRefreshOutcome>("done"));
        const act = ownerFillAction(app, watchlistBulkOwner({ list: () => [bare(1), bare(2)] }, { refreshEntry }, checks(), noKey));
        act.start();
        expect(modal()?.textContent).toContain("2 titles with missing data");
        press("Fetch");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 0 filled, 2 still open"));
        expect(refreshEntry.mock.calls).toEqual([["Series/S1"], ["Series/S2"]]);
    });

    it("asks only the given ids that have a fillable gap", async () => {
        const cache = checks();
        cache.record("imdb:tt2", "seasons", "notfound");
        const full = movie({ id: "Movie/Full", imdbId: "tt9", cover: "c.jpg" });
        const refreshEntry = vi.fn((_id: string) => Promise.resolve<EntryRefreshOutcome>("done"));
        const act = ownerFillAction(app, watchlistBulkOwner({ list: () => [bare(1), bare(2), bare(3), full] }, { refreshEntry }, cache, noKey));
        act.startFor(["Series/S3", "Series/S2", "Movie/Full"]);
        expect(modal()?.textContent).toContain("1 title with missing data");
        press("Fetch");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toContain("Done"));
        expect(refreshEntry.mock.calls).toEqual([["Series/S3"]]);
    });

    it("starts no second run while one is active", () => {
        const refreshEntry = vi.fn();
        const act = ownerFillAction(app, watchlistBulkOwner({ list: () => [bare(1)] }, { refreshEntry }, checks(), noKey));
        act.start();
        act.startFor(["Series/S1"]);
        expect(document.body.querySelectorAll(".modal")).toHaveLength(1);
    });

    it("says there is nothing to fetch when none of the given ids has a fillable gap", () => {
        const act = ownerFillAction(app, watchlistBulkOwner({ list: () => [bare(1)] }, { refreshEntry: vi.fn() }, checks(), noKey));
        act.startFor(["Series/Other"]);
        expect(modal()).toBeNull();
        expect(Notice.shown).toEqual(["No title lacks data the sources could still fill, so there is nothing to fetch."]);
    });
});
