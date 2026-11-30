import { describe, expect, it, vi } from "vitest";
import { fakeEntry, type FakeEntry } from "../../../test/helpers/fakeEntry";
import type { ApiCheckQueue } from "../api/apiCheckQueue";
import { found, NOT_FOUND, type LookupResult } from "../api/lookup";
import type { EntryWrite } from "../storage/EntryWriter";
import { LocalStore } from "../storage/LocalStore";
import type { EntryRead } from "./EntryReader";
import { EntrySourceRefresh, filledValues, type RefreshCache, type RefreshField, type RefreshTarget } from "./EntrySourceRefresh";
import type { EntryRefreshOutcome } from "./refreshAll";
import { DeviceSourceCache } from "./SourceCache";

interface Data {
    authors: string[];
    pages: number;
    url: string;
}
const empty = (): Data => ({ authors: [], pages: 0, url: "" });

/** An owner asked by the entry's URL; what it asks and keeps are spies. */
class TestRefresh extends EntrySourceRefresh<FakeEntry, Data, Data> {
    readonly asked = vi.fn((_e: FakeEntry): Promise<LookupResult<Data>> => Promise.resolve(found(empty())));
    readonly settled = vi.fn((_id: string, _target: RefreshTarget<FakeEntry>, _answer: Data, _fields: readonly RefreshField[]): Promise<EntryRefreshOutcome> => Promise.resolve("done"));

    constructor(entries: Pick<EntryRead<FakeEntry>, "get">, writer: Pick<EntryWrite<FakeEntry>, "saveQuiet" | "flush">, cache: RefreshCache<Data>, queue: Pick<ApiCheckQueue, "enqueue" | "stop">) {
        super(entries, writer, cache, queue, ["authors", "pages", "url"]);
    }

    protected keyOf(entry: FakeEntry): string | null {
        return entry.url ? `k:${entry.url}` : null;
    }
    protected adoptKey(entry: FakeEntry): string | null {
        return entry.url ? `k:${entry.url}` : null;
    }
    protected ask(entry: FakeEntry): Promise<LookupResult<Data>> {
        return this.asked(entry);
    }
    protected settle(id: string, target: RefreshTarget<FakeEntry>, answer: Data, fields: readonly RefreshField[]): Promise<EntryRefreshOutcome> {
        return this.settled(id, target, answer, fields);
    }
    keep(key: string, fields: readonly RefreshField[], data: Data, coverSet: boolean, partial?: boolean): Promise<void> {
        return this.keepAnswer(key, fields, data, coverSet, partial);
    }
    write(id: string, change: (e: FakeEntry) => FakeEntry): Promise<FakeEntry | null> {
        return this.writeNote(id, change);
    }
}

function setup(entry: FakeEntry, saveOk = true) {
    let file: unknown;
    const store = new LocalStore({ loadData: () => Promise.resolve(file), saveData: (d) => { file = d; return Promise.resolve(); } });
    const cache: RefreshCache<Data> & DeviceSourceCache<Data, RefreshField> = new DeviceSourceCache<Data, RefreshField>(store, () => 1_000, {
        storeKey: "test",
        fields: ["details", "cover"],
        empty,
        read: () => empty(),
        has: {},
    });
    const notes = new Map([[entry.id, entry]]);
    const writer = {
        flush: vi.fn(() => Promise.resolve()),
        saveQuiet: vi.fn((before: FakeEntry, after: FakeEntry) => {
            if (saveOk) notes.set(after.id, after);
            return Promise.resolve({ id: before.id, ok: saveOk });
        }),
    };
    const queue = { enqueue: <T,>(task: () => Promise<T>): Promise<T> => task(), stop: vi.fn() };
    const refresh = new TestRefresh({ get: (id: string) => notes.get(id) }, writer, cache, queue);
    return { refresh, cache, writer, queue };
}

describe("filledValues", () => {
    it("keeps only the listed keys holding a value", () => {
        expect(filledValues({ authors: [], pages: 3, url: "" }, ["authors", "pages", "url"])).toEqual({ pages: 3 });
        expect(filledValues({ authors: ["A"], pages: 0, url: "u" }, ["authors", "url"])).toEqual({ authors: ["A"], url: "u" });
    });
});

describe("EntrySourceRefresh", () => {
    it("adopt keeps the answer's values and checks the cover only when the note has one", async () => {
        const { refresh, cache } = setup(fakeEntry({ id: "a", url: "x" }));
        await refresh.adopt("a", { authors: ["A"], pages: 0, url: "" });
        expect(cache.get("k:x")).toEqual({ authors: ["A"], pages: 0, url: "" });
        expect(cache.lastResult("k:x", "details")).toBe("ok");
        expect(cache.lastResult("k:x", "cover")).toBeUndefined();
        const withCover = setup(fakeEntry({ id: "a", url: "x", cover: "c" }));
        await withCover.refresh.adopt("a", empty());
        expect(withCover.cache.lastResult("k:x", "cover")).toBe("ok");
    });

    it("adopt does nothing for an entry without a key", async () => {
        const { refresh, cache } = setup(fakeEntry({ id: "a" }));
        await refresh.adopt("a", { authors: ["A"], pages: 1, url: "" });
        expect(cache.get("k:")).toBeUndefined();
    });

    it("queueCover fetches the cover of an entry without one, once due", async () => {
        const entry = fakeEntry({ id: "a", url: "x" });
        const { refresh, cache } = setup(entry);
        refresh.queueCover("a");
        await vi.waitFor(() => expect(refresh.settled).toHaveBeenCalledWith("a", { entry, key: "k:x" }, empty(), ["cover"]));
        await cache.recordCheck("k:x", "cover", "notfound");
        refresh.settled.mockClear();
        refresh.queueCover("a");
        expect(refresh.settled).not.toHaveBeenCalled();
    });

    it("refreshDue asks for what is due, the cover only while the note has none", async () => {
        const { refresh, cache } = setup(fakeEntry({ id: "a", url: "x", cover: "c" }));
        refresh.refreshDue("a");
        await vi.waitFor(() => expect(refresh.settled).toHaveBeenCalledWith("a", expect.anything(), empty(), ["details"]));
        refresh.settled.mockClear();
        await cache.recordCheck("k:x", "details", "ok");
        refresh.refreshDue("a");
        refresh.refreshDue("nope");
        expect(refresh.settled).not.toHaveBeenCalled();
    });

    it("refreshEntry asks for everything; stop stops the queue", async () => {
        const { refresh, queue } = setup(fakeEntry({ id: "a", url: "x" }));
        expect(await refresh.refreshEntry("a")).toBe("done");
        expect(refresh.settled).toHaveBeenCalledWith("a", expect.anything(), empty(), ["details", "cover"]);
        refresh.stop();
        expect(queue.stop).toHaveBeenCalled();
    });

    it("a fetch asks only an entry with a key and records an answer without a hit as the check of the fields", async () => {
        const { refresh, cache } = setup(fakeEntry({ id: "a", url: "x" }));
        refresh.asked.mockResolvedValueOnce(NOT_FOUND);
        expect(await refresh.refreshEntry("a")).toBe("notfound");
        expect(refresh.settled).not.toHaveBeenCalled();
        expect([cache.lastResult("k:x", "details"), cache.lastResult("k:x", "cover")]).toEqual(["notfound", "notfound"]);
        const none = setup(fakeEntry({ id: "b" }));
        expect(await none.refresh.refreshEntry("b")).toBe("noid");
        expect(await none.refresh.refreshEntry("gone")).toBe("noid");
        expect(none.refresh.asked).not.toHaveBeenCalled();
    });

    it("keepAnswer records a missing cover as a miss, or as transient for a partial answer", async () => {
        const { refresh, cache } = setup(fakeEntry({ id: "a" }));
        await refresh.keep("k", ["details", "cover"], { authors: [], pages: 5, url: "" }, false);
        expect(cache.get("k")?.pages).toBe(5);
        expect([cache.lastResult("k", "details"), cache.lastResult("k", "cover")]).toEqual(["ok", "notfound"]);
        await refresh.keep("k", ["details", "cover"], empty(), false, true);
        expect([cache.lastResult("k", "details"), cache.lastResult("k", "cover")]).toEqual(["transient", "transient"]);
        expect(cache.get("k")?.pages).toBe(5);
    });

    it("writeNote flushes first, skips an unchanged note and reports a failed save", async () => {
        const { refresh, writer } = setup(fakeEntry({ id: "a", url: "x" }));
        expect(await refresh.write("a", (e) => e)).toEqual(expect.objectContaining({ id: "a" }));
        expect(writer.flush).toHaveBeenCalled();
        expect(writer.saveQuiet).not.toHaveBeenCalled();
        expect(await refresh.write("a", (e) => ({ ...e, cover: "c" }))).toEqual(expect.objectContaining({ cover: "c" }));
        expect(await refresh.write("gone", (e) => e)).toBeNull();
        const failing = setup(fakeEntry({ id: "a" }), false);
        expect(await failing.refresh.write("a", (e) => ({ ...e, cover: "c" }))).toBeNull();
    });
});
