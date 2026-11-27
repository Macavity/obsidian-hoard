import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../test/__mocks__/obsidian";
import { movie, series } from "../../modules/watchlist/domain/entryFakes";
import { fakeComic } from "../../modules/comics/domain/entryFakes";
import type { EntryRefreshOutcome } from "../../shared/services/refreshAll";
import { missingTotalsAction, refreshAllAction } from "./refreshAllAction";
import { watchlistBulkOwner } from "./watchlist";
import { comicsBulkOwner } from "./comics";

const app = {} as App;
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
    const act = refreshAllAction(app, [watchlistBulkOwner({ list: () => entries }, { refreshEntry }, { prune })]);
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
            watchlistBulkOwner({ list: () => [withId(1)] }, { refreshEntry: watchRefresh }, { prune: watchPrune }),
            comicsBulkOwner({ list: () => comics }, { refreshEntry: comicRefresh }, { prune: comicPrune }),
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

describe("missingTotalsAction", () => {
    it("refreshes only the titles that lack totals, of every owner, and does not prune", async () => {
        const watchRefresh = vi.fn((_id: string) => Promise.resolve<EntryRefreshOutcome>("done"));
        const comicRefresh = vi.fn((_id: string) => Promise.resolve<EntryRefreshOutcome>("done"));
        const watchPrune = vi.fn((_keep: ReadonlySet<string>) => Promise.resolve());
        const comicPrune = vi.fn((_keep: ReadonlySet<string>) => Promise.resolve());
        const watch = [series([], { id: "Series/A", imdbId: "tt1" }), series([{ episodes: 3 }], { id: "Series/B", imdbId: "tt2" }), withId(3)];
        const comics = [fakeComic({ id: "Comics/X", malId: 1, totalChapters: 9 }), fakeComic({ id: "Comics/Y", malId: 2 })];
        const act = missingTotalsAction(app, [
            watchlistBulkOwner({ list: () => watch }, { refreshEntry: watchRefresh }, { prune: watchPrune }),
            comicsBulkOwner({ list: () => comics }, { refreshEntry: comicRefresh }, { prune: comicPrune }),
        ]);
        act.start();
        expect(modal()?.textContent).toContain("2 titles that lack seasons or a chapter total");
        press("Fetch");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 2 fetched, 0 failed"));
        expect(watchRefresh.mock.calls).toEqual([["Series/A"]]);
        expect(comicRefresh.mock.calls).toEqual([["Comics/Y"]]);
        expect(watchPrune).not.toHaveBeenCalled();
        expect(comicPrune).not.toHaveBeenCalled();
    });

    it("ends a cancelled run with its own result text, without a skipped part", async () => {
        const release: Array<() => void> = [];
        const refreshEntry = vi.fn(() => new Promise<EntryRefreshOutcome>((resolve) => release.push(() => resolve("done"))));
        const act = missingTotalsAction(app, [watchlistBulkOwner({ list: () => [series([], { id: "Series/A", imdbId: "tt1" }), series([], { id: "Series/B", imdbId: "tt2" })] }, { refreshEntry }, { prune: vi.fn() })]);
        act.start();
        press("Fetch");
        await vi.waitFor(() => expect(refreshEntry).toHaveBeenCalledTimes(1));
        Notice.all.find((n) => n.messageEl.querySelector("button"))?.messageEl.querySelector("button")?.click();
        release[0]?.();
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Cancelled: 1 fetched, 0 failed"));
    });

    it("says so and asks nothing when no title lacks totals", () => {
        const refreshEntry = vi.fn();
        const act = missingTotalsAction(app, [watchlistBulkOwner({ list: () => [series([{ episodes: 3 }], { imdbId: "tt1" })] }, { refreshEntry }, { prune: vi.fn() })]);
        act.start();
        expect(modal()).toBeNull();
        expect(Notice.shown).toEqual(["No title lacks seasons or a chapter total, so there is nothing to fetch."]);
        expect(refreshEntry).not.toHaveBeenCalled();
    });

    it("asks nothing after a no", async () => {
        const refreshEntry = vi.fn();
        const act = missingTotalsAction(app, [watchlistBulkOwner({ list: () => [series([], { imdbId: "tt1" })] }, { refreshEntry }, { prune: vi.fn() })]);
        act.start();
        press("Cancel");
        await vi.waitFor(() => expect(modal()).toBeNull());
        expect(refreshEntry).not.toHaveBeenCalled();
    });
});
