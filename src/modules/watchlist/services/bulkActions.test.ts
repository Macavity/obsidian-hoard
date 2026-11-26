import { describe, expect, it, vi } from "vitest";
import { movie } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import { removeMany, setStatusMany } from "./bulkActions";

const NOW = new Date("2026-11-26T09:00:00.000Z");

describe("removeMany", () => {
    it("goes on after a failed removal and counts and names it", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const writer = { remove: vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(undefined) };
        expect(await removeMany(["a", "b", "c"], writer)).toEqual({ done: 2, failed: 1, failedIds: ["b"] });
    });

    it("removes in blocks of ten, each block after the one before", async () => {
        let running = 0;
        let most = 0;
        const remove = vi.fn(async () => {
            running++;
            most = Math.max(most, running);
            await Promise.resolve();
            running--;
        });
        const ids = Array.from({ length: 25 }, (_, i) => `id${i}`);
        expect(await removeMany(ids, { remove })).toEqual({ done: 25, failed: 0, failedIds: [] });
        expect(remove).toHaveBeenCalledTimes(25);
        expect(most).toBe(10);
    });
});

describe("setStatusMany", () => {
    const entries = new Map<string, WatchEntry>([
        ["a", movie({ id: "a", status: "Watching", priority: "High" })],
        ["b", movie({ id: "b", status: "Completed", lastWatched: "2020-01-01T00:00:00.000Z" })],
    ]);
    const read = { get: (id: string) => entries.get(id) };

    it("changes each entry like a single status change, as a bulk write, and counts vanished ones as failed", async () => {
        const save = vi.fn((_b: WatchEntry, a: WatchEntry, _opts?: { bulk?: boolean }) => Promise.resolve({ id: a.id, ok: true }));
        expect(await setStatusMany(["a", "b", "gone"], "Completed", read, { save }, () => NOW)).toEqual({ done: 2, failed: 1, failedIds: ["gone"] });
        expect(save.mock.calls.map((c) => c[2])).toEqual([{ bulk: true }, { bulk: true }]);
        expect(save.mock.calls[0]?.[1]).toMatchObject({ id: "a", status: "Completed", priority: "", lastWatched: NOW.toISOString() });
        expect(save.mock.calls[1]?.[1]).toMatchObject({ id: "b", lastWatched: "2020-01-01T00:00:00.000Z" });
    });

    it("counts and names a save that did not write or threw as failed and goes on", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const save = vi
            .fn()
            .mockResolvedValueOnce({ id: "a", ok: false })
            .mockRejectedValueOnce(new Error("x"));
        expect(await setStatusMany(["a", "b"], "Dropped", read, { save }, () => NOW)).toEqual({ done: 0, failed: 2, failedIds: ["a", "b"] });
        expect(save).toHaveBeenCalledTimes(2);
    });
});
