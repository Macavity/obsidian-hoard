import { describe, expect, it, vi } from "vitest";
import { type EntryRefreshOutcome, refreshAllTitles } from "./refreshAll";

const never = (): boolean => false;

describe("refreshAllTitles", () => {
    it("counts entries without a source id as skipped and failures as failed", async () => {
        const outcomes: Record<string, EntryRefreshOutcome> = { a: "done", b: "noid", c: "notfound", d: "done", e: "unsaved" };
        const result = await refreshAllTitles(() => ["a", "b", "c", "d", "e"], (id) => Promise.resolve(outcomes[id] ?? "failed"), vi.fn(), vi.fn(), never);
        expect(result).toEqual({
            refreshed: 2,
            failures: [
                { id: "c", reason: "notfound" },
                { id: "e", reason: "unsaved" },
            ],
            skipped: 1,
            cancelled: false,
        });
    });

    it("counts a refresh that throws as failed and goes on", async () => {
        const refreshEntry = vi.fn((id: string): Promise<EntryRefreshOutcome> => (id === "a" ? Promise.reject(new Error("io")) : Promise.resolve("done")));
        const result = await refreshAllTitles(() => ["a", "b"], refreshEntry, vi.fn(), vi.fn(), never);
        expect(result).toMatchObject({ refreshed: 1, failures: [{ id: "a", reason: "error" }] });
    });

    it("stops between entries when cancelled and leaves the rest alone", async () => {
        const seen: string[] = [];
        const prune = vi.fn();
        const result = await refreshAllTitles(
            () => ["a", "b", "c"],
            (id) => (seen.push(id), Promise.resolve("done" as const)),
            prune,
            vi.fn(),
            () => seen.length >= 2,
        );
        expect(seen).toEqual(["a", "b"]);
        expect(result).toMatchObject({ refreshed: 2, cancelled: true });
        expect(prune).not.toHaveBeenCalled();
    });

    it("reports progress before the first entry and after each", async () => {
        const progress = vi.fn();
        await refreshAllTitles(() => ["a", "b"], () => Promise.resolve("done"), vi.fn(), progress, never);
        expect(progress.mock.calls).toEqual([[0, 2], [1, 2], [2, 2]]);
    });

    it("prunes the cache to the keys in use only after a complete run", async () => {
        const prune = vi.fn((_keep: ReadonlySet<string>) => Promise.resolve());
        const keys = new Set(["imdb:tt1"]);
        await refreshAllTitles(() => ["a"], () => Promise.resolve("done"), () => prune(keys), vi.fn(), never);
        expect(prune).toHaveBeenCalledWith(keys);
    });

    it("keeps the result when pruning fails", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const result = await refreshAllTitles(() => ["a"], () => Promise.resolve("done"), () => Promise.reject(new Error("io")), vi.fn(), never);
        expect(result).toMatchObject({ refreshed: 1, cancelled: false });
        expect(error).toHaveBeenCalled();
    });
});
