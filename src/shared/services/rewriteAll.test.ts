import { describe, expect, it, vi } from "vitest";
import { rewriteAllNotes } from "./rewriteAll";
import type { SaveResult } from "../storage/EntryWriter";

const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `Movie/M${i}`);
const ok = (id: string): Promise<SaveResult> => Promise.resolve({ id, ok: true });
const never = (): boolean => false;

describe("rewriteAllNotes", () => {
    it("works in chunks of ten, reports progress and stops when asked", async () => {
        let n = 0;
        const r = await rewriteAllNotes(() => ids(25), ok, (done) => (n = done), () => n >= 10);
        expect(r).toEqual({ done: 10, failed: 0, failedIds: [], cancelled: true });
    });

    it("counts and names failures and goes on", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const rewrite = vi.fn((id: string): Promise<SaveResult> => {
            if (id === "Movie/M1") return Promise.resolve({ id, ok: false });
            if (id === "Movie/M2") return Promise.reject(new Error("io"));
            return ok(id);
        });
        const r = await rewriteAllNotes(() => ids(4), rewrite, vi.fn(), never);
        expect(r).toEqual({ done: 2, failed: 2, failedIds: ["Movie/M1", "Movie/M2"], cancelled: false });
        expect(rewrite).toHaveBeenCalledTimes(4);
    });

    it("reports progress at the start and after each chunk", async () => {
        const progress = vi.fn();
        await rewriteAllNotes(() => ids(25), ok, progress, never);
        expect(progress.mock.calls).toEqual([[0, 25], [10, 25], [20, 25], [25, 25]]);
    });

    it("yields between chunks", async () => {
        vi.useFakeTimers();
        try {
            const rewrite = vi.fn(ok);
            const run = rewriteAllNotes(() => ids(15), rewrite, vi.fn(), never);
            for (let i = 0; i < 50; i++) await Promise.resolve();
            expect(rewrite).toHaveBeenCalledTimes(10);
            await vi.runAllTimersAsync();
            await expect(run).resolves.toEqual({ done: 15, failed: 0, failedIds: [], cancelled: false });
        } finally {
            vi.useRealTimers();
        }
    });

    it("does nothing for no notes", async () => {
        const rewrite = vi.fn(ok);
        expect(await rewriteAllNotes(() => [], rewrite, vi.fn(), never)).toEqual({ done: 0, failed: 0, failedIds: [], cancelled: false });
        expect(rewrite).not.toHaveBeenCalled();
    });
});
