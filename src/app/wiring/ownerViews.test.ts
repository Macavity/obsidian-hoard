import { describe, expect, it, vi } from "vitest";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { fakeEntry, type FakeEntry } from "../../../test/helpers/fakeEntry";
import { cachedTabSources, entryDetailActions, entryOpeners } from "./ownerViews";

type Item = FakeEntry & { author: string[] };

describe("cachedTabSources", () => {
    const cache = { get: vi.fn((key: string) => (key === "k:a" ? { authors: ["Cached"] } : undefined)), onChange: vi.fn(() => () => undefined) };
    const refresh = { queueCover: vi.fn(), refreshCover: vi.fn(() => Promise.resolve("found")) };
    const tab = cachedTabSources({ cache, refresh }, (e: Item) => (e.url ? `k:${e.url}` : null), (e, data) => (e.author.length > 0 ? e.author : (data?.authors ?? [])));

    it("reads the authors shown from the data cached under the entry's key", () => {
        expect(tab.authorOf({ ...fakeEntry({ url: "a" }), author: [] })).toEqual(["Cached"]);
        expect(tab.authorOf({ ...fakeEntry(), author: [] })).toEqual([]);
        expect(tab.authorOf({ ...fakeEntry({ url: "a" }), author: ["Own"] })).toEqual(["Own"]);
    });
    it("passes covers and changes through to the refresh and the cache", async () => {
        tab.queueCover("x");
        expect(refresh.queueCover).toHaveBeenCalledWith("x");
        expect(await tab.refreshCover("x")).toBe("found");
        const cb = vi.fn();
        tab.onChange(cb);
        expect(cache.onChange).toHaveBeenCalled();
    });
});

describe("entryDetailActions", () => {
    it("removes through the writer and links to the owner's edit and note", async () => {
        const { app } = createFakeApp({});
        const writer = { saveQuiet: vi.fn(() => Promise.resolve({ ok: true })), remove: vi.fn(() => Promise.resolve()) };
        const links = { openEdit: vi.fn(), openNote: vi.fn(() => true) };
        const entry = fakeEntry({ id: "a" });
        const actions = entryDetailActions(app, { get: () => entry }, writer, links, () => ["A"]);
        await actions.remove("a");
        expect(writer.remove).toHaveBeenCalledWith("a");
        actions.openEdit("a");
        expect(actions.openNote("a")).toBe(true);
        expect(links.openEdit).toHaveBeenCalledWith("a");
        actions.toggleFavorite("a");
        expect(writer.saveQuiet).toHaveBeenCalledWith(entry, expect.objectContaining({ favorite: true }));
        expect(actions.authorOf(entry)).toEqual(["A"]);
    });
});

describe("entryOpeners", () => {
    const own = { showDetail: vi.fn(), openEdit: vi.fn(), toggleFavorite: vi.fn() };
    it("leads to the owner's views and offers + only with openAdd", () => {
        const { app } = createFakeApp({});
        const openers = entryOpeners(app, own);
        openers.openDetail("a");
        openers.openEdit("a");
        openers.toggleFavorite("a");
        expect([own.showDetail, own.openEdit, own.toggleFavorite].map((f) => f.mock.calls)).toEqual([[["a"]], [["a"]], [["a"]]]);
        expect(openers.openAdd).toBeUndefined();
        const add = vi.fn();
        expect(entryOpeners(app, own, undefined, add).openAdd).toBe(add);
    });
    it("fetches what is due before the detail view opens, with sources", () => {
        const { app } = createFakeApp({});
        const sources = { refresh: { refreshDue: vi.fn() } };
        entryOpeners(app, own, sources).openDetail("b");
        expect(sources.refresh.refreshDue).toHaveBeenCalledWith("b");
        expect(own.showDetail).toHaveBeenCalledWith("b");
    });
});
