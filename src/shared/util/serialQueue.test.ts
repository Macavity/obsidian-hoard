import { describe, expect, it, vi } from "vitest";
import { SerialQueue } from "./serialQueue";

describe("SerialQueue", () => {
    it("starts each task after the one before finished", async () => {
        const queue = new SerialQueue();
        const order: string[] = [];
        const slow = queue.run(async () => {
            await new Promise((r) => setTimeout(r, 5));
            order.push("slow");
        }, "failed");
        const fast = queue.run(() => Promise.resolve(void order.push("fast")), "failed");
        await Promise.all([slow, fast]);
        expect(order).toEqual(["slow", "fast"]);
    });

    it("logs a failed task with its message and goes on", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const queue = new SerialQueue();
        await queue.run(() => Promise.reject(new Error("boom")), "could not save");
        expect(error).toHaveBeenCalledWith("could not save", expect.any(Error));
        const ran = vi.fn(() => Promise.resolve());
        await queue.run(ran, "x");
        expect(ran).toHaveBeenCalled();
        error.mockRestore();
    });
});
