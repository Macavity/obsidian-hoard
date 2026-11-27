import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../test/__mocks__/obsidian";
import { movie } from "../../modules/watchlist/domain/entryFakes";
import { fakeComic } from "../../modules/comics/domain/entryFakes";
import type { SaveResult } from "../../shared/storage/EntryWriter";
import { comicsBulkOwner } from "./comics";
import { rewriteAllAction } from "./rewriteAllAction";
import { watchlistBulkOwner } from "./watchlist";

const app = {} as App;
const entry = (n: number) => movie({ id: `Movie/M${n}`, name: `M${n}` });

const modal = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".modal");
const press = (text: string): void => {
    const btn = Array.from(modal()?.querySelectorAll("button") ?? []).find((b) => b.textContent === text);
    if (!btn) throw new Error(`no button ${text}`);
    btn.click();
};
const cancelButton = (): HTMLButtonElement | null | undefined => Notice.all.find((n) => n.messageEl.querySelector("button"))?.messageEl.querySelector("button");

function setup(entries = [entry(1), entry(2)], outcome: (id: string, opts?: { bulk?: boolean }) => Promise<SaveResult> = (id) => Promise.resolve({ id, ok: true })) {
    const rewrite = vi.fn(outcome);
    const act = rewriteAllAction(app, [watchlistBulkOwner({ list: () => entries }, { rewrite }, { refreshEntry: vi.fn() }, { prune: vi.fn() })]);
    return { act, rewrite };
}

afterEach(() => {
    document.body.empty();
    Notice.shown.length = 0;
    Notice.durations.length = 0;
    Notice.all.length = 0;
    vi.restoreAllMocks();
});

describe("rewriteAllAction", () => {
    it("says so and asks nothing for an empty watchlist", () => {
        const { act, rewrite } = setup([]);
        act.start();
        expect(modal()).toBeNull();
        expect(Notice.shown).toEqual(["No notes to rewrite."]);
        expect(rewrite).not.toHaveBeenCalled();
    });

    it("names the count, rewrites every note after a yes as a bulk run and ends with one result naming the failed", async () => {
        const { act, rewrite } = setup([entry(1), entry(2), entry(3)], (id) => Promise.resolve({ id, ok: id !== "Movie/M2" }));
        act.start();
        expect(modal()?.textContent).toContain("Rewrite the properties of 3 notes?");
        press("Rewrite properties");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 2 notes rewritten, 1 failed: M2."));
        expect(rewrite.mock.calls).toEqual([["Movie/M1", { bulk: true }], ["Movie/M2", { bulk: true }], ["Movie/M3", { bulk: true }]]);
        expect(Notice.all.find((n) => n.messageEl.querySelector("button"))?.hidden).toBe(true);
    });

    it("does nothing after a no", async () => {
        const { act, rewrite } = setup();
        act.start();
        press("Cancel");
        await vi.waitFor(() => expect(modal()).toBeNull());
        expect(rewrite).not.toHaveBeenCalled();
        expect(Notice.shown).toEqual([]);
    });

    it("stops at Cancel and starts no second run while one is active", async () => {
        const release: Array<() => void> = [];
        const { act, rewrite } = setup([entry(1), entry(2)], (id) => new Promise((resolve) => release.push(() => resolve({ id, ok: true }))));
        act.start();
        act.start();
        expect(document.body.querySelectorAll(".modal")).toHaveLength(1);
        press("Rewrite properties");
        await vi.waitFor(() => expect(rewrite).toHaveBeenCalledTimes(1));
        act.start();
        expect(modal()).toBeNull();
        cancelButton()?.click();
        release[0]?.();
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Cancelled: 1 rewritten, 0 failed"));
        expect(rewrite).toHaveBeenCalledTimes(1);
    });

    it("stops after the note in flight once the plugin unloads, without a result notice", async () => {
        let release = (): void => undefined;
        const held = new Promise<SaveResult>((resolve) => { release = () => resolve({ id: "Movie/M1", ok: true }); });
        const { act, rewrite } = setup([entry(1), entry(2)], () => held);
        act.start();
        press("Rewrite properties");
        await vi.waitFor(() => expect(rewrite).toHaveBeenCalledTimes(1));
        const shown = Notice.shown.length;
        act.stop();
        release();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(rewrite).toHaveBeenCalledTimes(1);
        expect(Notice.shown).toHaveLength(shown);
        act.start();
        expect(modal()).toBeNull();
    });

    it("rewrites the notes of the watchlist and the comics, each through its owner's writer, with one result", async () => {
        const watchRewrite = vi.fn((id: string, _opts?: { bulk?: boolean }) => Promise.resolve({ id, ok: true }));
        const comicRewrite = vi.fn((id: string, _opts?: { bulk?: boolean }) => Promise.resolve({ id, ok: id !== "Comics/B" }));
        const act = rewriteAllAction(app, [
            watchlistBulkOwner({ list: () => [entry(1)] }, { rewrite: watchRewrite }, { refreshEntry: vi.fn() }, { prune: vi.fn() }),
            comicsBulkOwner({ list: () => [fakeComic({ id: "Comics/A", name: "A" }), fakeComic({ id: "Comics/B", name: "B" })] }, { rewrite: comicRewrite }, { refreshEntry: vi.fn() }, { prune: vi.fn() }),
        ]);
        act.start();
        expect(modal()?.textContent).toContain("Rewrite the properties of 3 notes?");
        press("Rewrite properties");
        await vi.waitFor(() => expect(Notice.shown.at(-1)).toBe("Done: 2 notes rewritten, 1 failed: B."));
        expect(watchRewrite.mock.calls).toEqual([["Movie/M1", { bulk: true }]]);
        expect(comicRewrite.mock.calls).toEqual([["Comics/A", { bulk: true }], ["Comics/B", { bulk: true }]]);
    });
});
