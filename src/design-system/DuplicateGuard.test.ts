import { describe, expect, it, vi } from "vitest";
import { DuplicateGuard } from "./DuplicateGuard";

const MESSAGE = '"Dark" already exists. Save anyway?';

function setup() {
    const host = document.createElement("div");
    const guard = new DuplicateGuard(host);
    const button = (text: string): HTMLButtonElement => {
        const found = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === text);
        if (!found) throw new Error(`no button ${text}`);
        return found;
    };
    return { host, guard, button, warnings: () => host.querySelectorAll(".hoard-duplicate") };
}

describe("DuplicateGuard", () => {
    it("lets a free name through without a warning", () => {
        const { guard, warnings } = setup();
        expect(guard.pass(false, MESSAGE, vi.fn())).toBe(true);
        expect(warnings()).toHaveLength(0);
    });

    it("stops a taken name once with the message, Continue and Cancel", () => {
        const { host, guard, warnings } = setup();
        expect(guard.pass(true, MESSAGE, vi.fn())).toBe(false);
        expect(warnings()).toHaveLength(1);
        expect(host.querySelector(".hoard-duplicate__text")?.textContent).toBe(MESSAGE);
        expect(Array.from(host.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["Continue", "Cancel"]);
    });

    it("lets the second submit through while the warning shows, and removes it", () => {
        const { guard, warnings } = setup();
        guard.pass(true, MESSAGE, vi.fn());
        expect(guard.pass(true, MESSAGE, vi.fn())).toBe(true);
        expect(warnings()).toHaveLength(0);
        expect(guard.pass(true, MESSAGE, vi.fn())).toBe(false);
    });

    it("Continue runs the save again, which then passes once", () => {
        const { guard, button } = setup();
        const results: boolean[] = [];
        const retry = (): void => {
            results.push(guard.pass(true, MESSAGE, retry));
        };
        guard.pass(true, MESSAGE, retry);
        button("Continue").click();
        expect(results).toEqual([true]);
    });

    it("Cancel removes the warning, and the next save asks again", () => {
        const { guard, button, warnings } = setup();
        const retry = vi.fn();
        guard.pass(true, MESSAGE, retry);
        button("Cancel").click();
        expect(warnings()).toHaveLength(0);
        expect(retry).not.toHaveBeenCalled();
        expect(guard.pass(true, MESSAGE, retry)).toBe(false);
    });

    it("reset (the name changed) withdraws the warning, so the next save asks again", () => {
        const { guard, warnings } = setup();
        guard.pass(true, MESSAGE, vi.fn());
        guard.reset();
        expect(warnings()).toHaveLength(0);
        expect(guard.pass(true, MESSAGE, vi.fn())).toBe(false);
    });
});
