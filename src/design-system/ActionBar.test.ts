import { describe, expect, it, vi } from "vitest";
import { renderActionBar } from "./ActionBar";

const STATUSES = [
    { value: "planned", label: "Planned" },
    { value: "watching", label: "Watching" },
];

function setup() {
    const host = document.createElement("div");
    const onDelete = vi.fn();
    const onStatus = vi.fn();
    const bar = renderActionBar(host, { deleteLabel: "Delete selected", onDelete, statusPlaceholder: "Status…", statuses: STATUSES, onStatus });
    const select = bar.querySelector("select") as HTMLSelectElement;
    return { host, bar, select, onDelete, onStatus };
}

describe("renderActionBar", () => {
    it("renders a labelled delete button that calls onDelete", () => {
        const { bar, onDelete } = setup();
        const btn = bar.querySelector("button") as HTMLButtonElement;
        expect(btn.getAttribute("aria-label")).toBe("Delete selected");
        expect(btn.getAttribute("data-icon")).toBe("x");
        btn.click();
        expect(onDelete).toHaveBeenCalledTimes(1);
    });

    it("offers the placeholder first, then the statuses", () => {
        const { select } = setup();
        const options = Array.from(select.options).map((o) => [o.value, o.textContent]);
        expect(options).toEqual([["", "Status…"], ["planned", "Planned"], ["watching", "Watching"]]);
        expect(select.value).toBe("");
    });

    it("reports a chosen status and resets to the placeholder", () => {
        const { select, onStatus } = setup();
        select.value = "watching";
        select.dispatchEvent(new Event("change"));
        expect(onStatus).toHaveBeenCalledWith("watching");
        expect(select.value).toBe("");
    });

    it("ignores a change back to the placeholder", () => {
        const { select, onStatus } = setup();
        select.value = "";
        select.dispatchEvent(new Event("change"));
        expect(onStatus).not.toHaveBeenCalled();
    });
});
