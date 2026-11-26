import { describe, expect, it, vi } from "vitest";
import { removeMany } from "./bulkActions";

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
