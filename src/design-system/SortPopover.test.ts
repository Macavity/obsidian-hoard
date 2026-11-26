import { afterEach, describe, expect, it, vi } from "vitest";
import type { SortChoice } from "../shared/listing/listOrder";
import { openSortPopover, type SortKeySpec, type SortPopoverTexts } from "./SortPopover";

const KEYS: readonly SortKeySpec[] = [
    { id: "title", label: "Title", defaultDir: "asc" },
    { id: "rating", label: "Rating", defaultDir: "desc" },
    { id: "added", label: "Date added", defaultDir: "desc" },
];
const TEXTS: SortPopoverTexts = { sortBy: "Sort by", thenBy: "Then by", none: "None", ascending: "Ascending", descending: "Descending" };
const CHOICE: SortChoice = { key: "title", dir: "desc", secondKey: null, secondDir: "asc" };

function setup(choice: SortChoice = CHOICE) {
    const anchor = document.body.createEl("button", { text: "Sorting" });
    const onChange = vi.fn();
    const handle = openSortPopover(anchor, { keys: KEYS, choice, texts: TEXTS, onChange });
    return { anchor, onChange, handle };
}

const panel = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".hoard-sort-popover");
const rows = (): HTMLElement[] => Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-sort-popover__row"));
const selectOf = (i: number): HTMLSelectElement => {
    const sel = rows()[i]?.querySelector("select");
    if (!sel) throw new Error("no select");
    return sel;
};
const dirBtn = (i: number): HTMLButtonElement => {
    const btn = rows()[i]?.querySelector("button");
    if (!btn) throw new Error("no button");
    return btn;
};
function pick(i: number, value: string): void {
    const sel = selectOf(i);
    sel.value = value;
    sel.dispatchEvent(new Event("change"));
}

afterEach(() => document.body.empty());

describe("openSortPopover", () => {
    it("draws two labelled rows under the anchor in the document body", () => {
        const { anchor } = setup();
        const el = panel();
        expect(el?.parentElement).toBe(document.body);
        expect(el && anchor.ownerDocument.body.contains(el)).toBe(true);
        expect(rows().map((r) => r.querySelector("span")?.textContent)).toEqual(["Sort by", "Then by"]);
        expect(Array.from(selectOf(0).options).map((o) => o.textContent)).toEqual(["Title", "Rating", "Date added"]);
    });

    it("shows the current choice", () => {
        setup({ key: "rating", dir: "asc", secondKey: "added", secondDir: "desc" });
        expect(selectOf(0).value).toBe("rating");
        expect(selectOf(1).value).toBe("added");
        expect(dirBtn(0).textContent).toBe("↑");
        expect(dirBtn(1).textContent).toBe("↓");
        expect(dirBtn(0).getAttribute("aria-label")).toBe("Ascending");
        expect(dirBtn(1).getAttribute("aria-label")).toBe("Descending");
    });

    it("offers None first for the second criterion only, selected when null", () => {
        setup();
        expect(Array.from(selectOf(1).options)[0]?.textContent).toBe("None");
        expect(Array.from(selectOf(0).options).some((o) => o.textContent === "None")).toBe(false);
        expect(selectOf(1).value).toBe("");
    });

    it("resets the direction to the key's default when the key changes and closes", () => {
        const { onChange } = setup();
        pick(0, "rating");
        expect(onChange).toHaveBeenCalledWith({ key: "rating", dir: "desc", secondKey: null, secondDir: "asc" });
        expect(panel()).toBeNull();
    });

    it("resets the second direction to its key's default", () => {
        const { onChange } = setup();
        pick(1, "title");
        expect(onChange).toHaveBeenCalledWith({ key: "title", dir: "desc", secondKey: "title", secondDir: "asc" });
    });

    it("sets secondKey to null for None", () => {
        const { onChange } = setup({ key: "title", dir: "asc", secondKey: "rating", secondDir: "desc" });
        pick(1, "");
        expect(onChange).toHaveBeenCalledWith({ key: "title", dir: "asc", secondKey: null, secondDir: "desc" });
    });

    it("flips a direction on its button and closes", () => {
        const { onChange } = setup();
        dirBtn(0).click();
        expect(onChange).toHaveBeenLastCalledWith({ ...CHOICE, dir: "asc" });
        expect(panel()).toBeNull();
    });

    it("flips the second direction on its button", () => {
        const { onChange } = setup();
        dirBtn(1).click();
        expect(onChange).toHaveBeenCalledWith({ ...CHOICE, secondDir: "desc" });
    });

    it("closes on an outside mousedown without a change, not on an inside one", () => {
        const { onChange } = setup();
        panel()?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        expect(panel()).not.toBeNull();
        document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        expect(panel()).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("close() removes the panel and its listener, and is idempotent", () => {
        const { handle } = setup();
        handle.close();
        handle.close();
        expect(panel()).toBeNull();
    });

    it("keeps the panel inside the viewport", () => {
        const anchor = document.body.createEl("button");
        anchor.getBoundingClientRect = () => ({ left: 360, right: 380, top: 10, bottom: 40, width: 20, height: 30, x: 360, y: 10, toJSON: () => ({}) });
        vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
        vi.stubGlobal("innerWidth", 375);
        openSortPopover(anchor, { keys: KEYS, choice: CHOICE, texts: TEXTS, onChange: vi.fn() });
        const style = panel()?.getAttribute("style") ?? "";
        expect(style).toContain("--hoard-sort-popover-left: 167px");
        expect(style).toContain("--hoard-sort-popover-top: 44px");
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });
});
