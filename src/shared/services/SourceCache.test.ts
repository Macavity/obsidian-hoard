import { describe, expect, it, vi } from "vitest";
import { readOptionalNumber, readRecord, readString } from "../domain/read";
import { DeviceSourceCache, type SourceCacheSpec } from "./SourceCache";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

/** A small owner: a name that is final once found, a cover that only counts its check, a score that ages. */
interface Data { name: string; score: number; scoreAt: number }
type Field = "name" | "cover" | "score";

const SPEC: SourceCacheSpec<Data, Field> = {
    storeKey: "things",
    fields: ["name", "cover", "score"],
    empty: () => ({ name: "", score: 0, scoreAt: 0 }),
    read: (v) => {
        const r = readRecord(v);
        return { name: readString(r.name), score: readOptionalNumber(r.score) ?? 0, scoreAt: readOptionalNumber(r.scoreAt) ?? 0 };
    },
    has: { name: (d) => d.name !== "" },
    expiring: { score: { fetchedAt: (d) => d.scoreAt, maxAge: 10 * DAY } },
};

/** An in-memory device store; `file` is what reached it. */
function memoryStore(initial: Record<string, unknown> = {}) {
    const file: Record<string, unknown> = structuredClone(initial);
    return {
        file,
        get: <T>(key: string, read: (v: unknown) => T | undefined): T | undefined => (key in file ? read(file[key]) : undefined),
        set: vi.fn((key: string, value: unknown) => {
            file[key] = structuredClone(value);
            return Promise.resolve();
        }),
    };
}

function make(initial?: Record<string, unknown>) {
    const clock = { now: 0 };
    const store = memoryStore(initial);
    return { cache: new DeviceSourceCache(store, () => clock.now, SPEC), clock, store };
}

describe("DeviceSourceCache", () => {
    it("keeps the owner's data under its store key and reads it back tolerantly", async () => {
        const { cache, store } = make();
        await cache.patch("x:1", { name: "A" });
        await cache.recordCheck("x:1", "cover", "notfound");
        expect(Object.keys(store.file)).toEqual(["things"]);
        const reloaded = new DeviceSourceCache(memoryStore(store.file), () => 0, SPEC);
        expect(reloaded.get("x:1")).toEqual({ name: "A", score: 0, scoreAt: 0 });
        expect(reloaded.due("x:1", "cover")).toBe(false);

        const broken = new DeviceSourceCache(memoryStore({ things: { "x:1": { data: { name: 3 }, checks: { cover: { at: "x", result: "ok" } } }, bad: 1 } }), () => 0, SPEC);
        expect(broken.get("x:1")).toEqual({ name: "", score: 0, scoreAt: 0 });
        expect(broken.due("x:1", "cover")).toBe(true);
        expect(broken.get("bad")).toBeUndefined();
    });

    it("holds a found value as final, a miss seven days, a network failure an hour, a missing key until reset", async () => {
        const { cache, clock } = make();
        await cache.patch("x:1", { name: "A" });
        await cache.recordCheck("x:2", "name", "transient");
        await cache.recordCheck("x:2", "cover", "notfound");
        await cache.recordCheck("x:3", "cover", "nokey");
        clock.now = HOUR;
        expect(cache.due("x:1", "name")).toBe(false);
        expect(cache.due("x:2", "name")).toBe(true);
        expect(cache.due("x:2", "cover")).toBe(false);
        clock.now = 7 * DAY;
        expect(cache.due("x:2", "cover")).toBe(true);
        expect(cache.due("x:3", "cover")).toBe(false);
        await cache.resetNoKey();
        expect(cache.due("x:3", "cover")).toBe(true);
    });

    it("fetches an expiring field again after its max age", async () => {
        const { cache, clock } = make();
        await cache.patch("x:1", { score: 7, scoreAt: 1 });
        clock.now = 9 * DAY;
        expect(cache.due("x:1", "score")).toBe(false);
        clock.now = 10 * DAY + 1;
        expect(cache.due("x:1", "score")).toBe(true);
    });

    it("prunes, batches into one write and tells listeners each changed key", async () => {
        const { cache, store } = make();
        const seen = vi.fn();
        const off = cache.onChange(seen);
        await cache.batch(async () => {
            await cache.patch("x:1", { name: "A" });
            await cache.patch("x:2", { name: "B" });
        });
        expect(store.set).toHaveBeenCalledTimes(1);
        await cache.prune(new Set(["x:2"]));
        off();
        await cache.patch("x:3", { name: "C" });
        expect(cache.get("x:1")).toBeUndefined();
        expect(seen.mock.calls.map(([key]: unknown[]) => key)).toEqual(["x:1", "x:2", "x:1"]);
    });
});

describe("okHolds", () => {
    const HELD: SourceCacheSpec<Data, Field> = { ...SPEC, okHolds: { name: 30 * DAY } };
    const makeHeld = () => {
        const clock = { now: 0 };
        return { cache: new DeviceSourceCache(memoryStore(), () => clock.now, HELD), clock };
    };

    it("makes a found field due again after its hold, even while the value is held", async () => {
        const { cache, clock } = makeHeld();
        await cache.patch("k", { name: "Held" });
        await cache.recordCheck("k", "name", "ok");
        clock.now = 29 * DAY;
        expect(cache.due("k", "name")).toBe(false);
        clock.now = 30 * DAY;
        expect(cache.due("k", "name")).toBe(true);
    });

    it("keeps a found field final without a hold", async () => {
        const { cache, clock } = make();
        await cache.recordCheck("k", "cover", "ok");
        clock.now = 400 * DAY;
        expect(cache.due("k", "cover")).toBe(false);
    });

    it("tells when a field was checked", async () => {
        const { cache, clock } = makeHeld();
        clock.now = 5;
        await cache.recordCheck("k", "cover", "notfound");
        expect(cache.checkedAt("k", "cover")).toBe(5);
        expect(cache.checkedAt("k", "name")).toBeUndefined();
    });

    it("leaves transient and notfound on their own retry times", async () => {
        const { cache, clock } = makeHeld();
        await cache.recordCheck("k", "name", "transient");
        clock.now = HOUR;
        expect(cache.due("k", "name")).toBe(true);
        clock.now = 2 * HOUR;
        await cache.recordCheck("k", "name", "notfound");
        clock.now = 2 * HOUR + 6 * DAY;
        expect(cache.due("k", "name")).toBe(false);
        clock.now = 2 * HOUR + 7 * DAY;
        expect(cache.due("k", "name")).toBe(true);
    });
});
