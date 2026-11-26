import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openShelfCustomize, type ShelfRow } from "./ShelfCustomizeModal";

const app = {} as App;
const modal = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".modal");
    if (!el) throw new Error("no modal open");
    return el;
};
const rowEls = (): HTMLElement[] => Array.from(modal().querySelectorAll<HTMLElement>(".hoard-shelf-customize__row"));
const move = (row: number, label: "Move up" | "Move down"): HTMLButtonElement =>
    rowEls()[row]!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const toggle = (row: number): HTMLInputElement => rowEls()[row]!.querySelector<HTMLInputElement>("input[type=checkbox]")!;

function open(initial: ShelfRow[]) {
    const state = initial.map((r) => ({ ...r }));
    const onMove = vi.fn((id: string, by: -1 | 1) => {
        const i = state.findIndex((r) => r.id === id);
        const [item] = state.splice(i, 1);
        state.splice(i + by, 0, item!);
    });
    const onToggle = vi.fn((id: string, on: boolean) => {
        state.find((r) => r.id === id)!.enabled = on;
    });
    openShelfCustomize(app, { title: "Customize shelves", hint: "Order and visibility", moveUp: "Move up", moveDown: "Move down", rows: () => state, onToggle, onMove });
    return { onMove, onToggle };
}

const ROWS: ShelfRow[] = [
    { id: "a", label: "A", enabled: true },
    { id: "b", label: "B", enabled: false },
    { id: "c", label: "C", enabled: true },
];

afterEach(() => document.body.empty());

describe("openShelfCustomize", () => {
    it("shows title, hint and one row per shelf with its toggle state", () => {
        open(ROWS);
        expect(modal().querySelector(".modal-title")?.textContent).toBe("Customize shelves");
        expect(modal().querySelector(".hoard-shelf-customize__hint")?.textContent).toBe("Order and visibility");
        expect(rowEls().map((r) => r.querySelector(".hoard-shelf-customize__name")?.textContent)).toEqual(["A", "B", "C"]);
        expect([0, 1, 2].map((i) => toggle(i).checked)).toEqual([true, false, true]);
        expect(modal().querySelector(".modal-button-container")).toBeNull();
    });

    it("disables up at the top and down at the bottom", () => {
        open(ROWS);
        expect(move(0, "Move up").disabled).toBe(true);
        expect(move(0, "Move down").disabled).toBe(false);
        expect(move(2, "Move down").disabled).toBe(true);
        expect(move(2, "Move up").disabled).toBe(false);
    });

    it("reports a move and redraws from rows()", () => {
        const { onMove } = open(ROWS);
        move(0, "Move down").click();
        expect(onMove).toHaveBeenCalledWith("a", 1);
        expect(rowEls().map((r) => r.querySelector(".hoard-shelf-customize__name")?.textContent)).toEqual(["B", "A", "C"]);
        expect(move(0, "Move up").disabled).toBe(true);
    });

    it("reports a toggle immediately and redraws", () => {
        const { onToggle } = open(ROWS);
        const box = toggle(1);
        box.checked = true;
        box.dispatchEvent(new Event("change"));
        expect(onToggle).toHaveBeenCalledWith("b", true);
        expect(toggle(1).checked).toBe(true);
    });
});
