import { describe, expect, it, vi } from "vitest";
import { lockToggle } from "./lockToggle";

const labels = { locked: "Kept by hand", unlocked: "Updated from sources" };

describe("lockToggle", () => {
    it("shows the state and reports a click with the other state", () => {
        const host = document.createElement("div");
        const onToggle = vi.fn();
        const handle = lockToggle(host, { locked: true, labels, onToggle });
        const btn = host.querySelector("button");
        if (!btn) throw new Error("no button");
        expect(btn.classList.contains("is-locked")).toBe(true);
        expect(btn.getAttribute("aria-label")).toBe("Kept by hand");
        expect(btn.getAttribute("aria-pressed")).toBe("true");
        btn.click();
        expect(onToggle).toHaveBeenCalledWith(false);
        handle.update(false);
        expect(btn.classList.contains("is-locked")).toBe(false);
        expect(btn.getAttribute("aria-label")).toBe("Updated from sources");
        expect(btn.getAttribute("aria-pressed")).toBe("false");
        btn.click();
        expect(onToggle).toHaveBeenLastCalledWith(true);
    });
});
