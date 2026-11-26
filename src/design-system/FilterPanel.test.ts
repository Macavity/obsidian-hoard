import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { type FilterDraft, type FilterPanelOptions, openFilterPanel } from "./FilterPanel";

const TEXTS = { selectAll: "Select all", deselectAll: "Deselect all", save: "Save", delete: "Delete", favorites: "Favorites", all: "All", apply: "Apply" };

const SECTIONS = [
    {
        id: "status",
        label: "Status",
        options: [
            { value: "Watching", label: "Watching" },
            { value: "Dropped", label: "Dropped" },
        ],
        exclusive: { id: "recentlyArrived", label: "Recently arrived" },
    },
    { id: "type", label: "Type", options: [{ value: "movie", label: "Movie" }] },
];

const emptyDraft = (): FilterDraft => ({ excludes: {}, exclusives: new Set(), favoritesOnly: false });

let anchor: HTMLElement;
let opts: FilterPanelOptions;
let onApply: Mock<(draft: FilterDraft) => void>;
let onSave: Mock<(draft: FilterDraft) => void>;
let onDelete: Mock<() => void>;

const panel = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".hoard-filter-panel");
    if (!el) throw new Error("no panel");
    return el;
};
const button = (text: string): HTMLButtonElement => {
    const b = Array.from(panel().querySelectorAll("button")).find((x) => x.textContent === text);
    if (!b) throw new Error(`no button ${text}`);
    return b;
};
/** The checkbox of the row whose label is `text` (the row's text without the leading marker). */
const box = (text: string): HTMLInputElement => {
    const row = Array.from(panel().querySelectorAll<HTMLElement>(".hoard-filter-panel__row")).find((r) => r.textContent?.endsWith(text));
    const cb = row?.querySelector("input");
    if (!cb) throw new Error(`no checkbox ${text}`);
    return cb;
};
const header = (label: string): HTMLElement => {
    const h = Array.from(panel().querySelectorAll<HTMLElement>(".hoard-filter-panel__section-header")).find((x) => x.textContent?.includes(label));
    if (!h) throw new Error(`no section ${label}`);
    return h;
};
const lastDraft = (): FilterDraft => onApply.mock.calls.at(-1)?.[0] ?? emptyDraft();
/** A custom property as set through setCssProps. */
const cssVar = (name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(panel().getAttribute("style") ?? "")?.[1]?.trim() ?? "";
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
    anchor = document.body.createEl("button", { text: "Filters" });
    onApply = vi.fn<(draft: FilterDraft) => void>();
    onSave = vi.fn<(draft: FilterDraft) => void>();
    onDelete = vi.fn<() => void>();
    opts = { sections: SECTIONS, draft: emptyDraft(), hasPreset: false, texts: TEXTS, onApply, onSavePreset: onSave, onDeletePreset: onDelete };
});

afterEach(() => {
    document.body.empty();
});

describe("openFilterPanel", () => {
    it("appends the panel to the anchor's body, with sections collapsed", () => {
        openFilterPanel(anchor, opts);
        expect(panel().parentElement).toBe(document.body);
        const contents = Array.from(panel().querySelectorAll(".hoard-filter-panel__section-content"));
        expect(contents).toHaveLength(2);
        expect(contents.every((c) => c.classList.contains("hoard-filter-panel__section-content--collapsed"))).toBe(true);
        header("Status").click();
        expect(contents[0]?.classList.contains("hoard-filter-panel__section-content--collapsed")).toBe(false);
        header("Status").click();
        expect(contents[0]?.classList.contains("hoard-filter-panel__section-content--collapsed")).toBe(true);
    });

    it("shows a checked box per included option and an unchecked one per excluded", () => {
        opts.draft.excludes.status = new Set(["Dropped"]);
        openFilterPanel(anchor, opts);
        expect(box("Watching").checked).toBe(true);
        expect(box("Dropped").checked).toBe(false);
        expect(box("All").checked).toBe(false);
    });

    it("applies nothing before Apply and hands over the draft then", () => {
        openFilterPanel(anchor, opts);
        box("Dropped").click();
        expect(onApply).not.toHaveBeenCalled();
        button("Apply").click();
        expect(lastDraft().excludes.status).toEqual(new Set(["Dropped"]));
        expect(panel).toThrow();
    });

    it("works on a copy of the caller's draft", () => {
        openFilterPanel(anchor, opts);
        box("Dropped").click();
        expect(opts.draft.excludes.status).toBeUndefined();
    });

    it("lets the exclusive option replace the section's excludes", () => {
        openFilterPanel(anchor, opts);
        box("Dropped").click();
        box("Recently arrived").click();
        expect(box("Dropped").checked).toBe(true);
        button("Apply").click();
        expect(lastDraft().excludes.status?.size ?? 0).toBe(0);
        expect(lastDraft().exclusives.has("recentlyArrived")).toBe(true);
    });

    it("unticks the exclusive option when a normal option of its section is touched", () => {
        opts.draft.exclusives.add("recentlyArrived");
        openFilterPanel(anchor, opts);
        expect(box("Recently arrived").checked).toBe(true);
        box("Dropped").click();
        expect(box("Recently arrived").checked).toBe(false);
        button("Apply").click();
        expect(lastDraft().exclusives.size).toBe(0);
    });

    it("toggles a whole section with All", () => {
        openFilterPanel(anchor, opts);
        box("All").click();
        expect(box("Watching").checked).toBe(false);
        expect(box("All").checked).toBe(false);
        box("All").click();
        expect(box("Watching").checked).toBe(true);
    });

    it("selects and deselects everything and resets favourites and exclusives", () => {
        opts.draft.favoritesOnly = true;
        opts.draft.exclusives.add("recentlyArrived");
        openFilterPanel(anchor, opts);
        button("Deselect all").click();
        expect(box("Watching").checked).toBe(false);
        expect(box("Movie").checked).toBe(false);
        expect(box("Favorites").checked).toBe(false);
        expect(box("Recently arrived").checked).toBe(false);
        button("Select all").click();
        expect(box("Movie").checked).toBe(true);
        button("Apply").click();
        expect(lastDraft()).toEqual({ excludes: { status: new Set(), type: new Set() }, exclusives: new Set(), favoritesOnly: false });
    });

    it("reports the favourites flag", () => {
        openFilterPanel(anchor, opts);
        box("Favorites").click();
        button("Apply").click();
        expect(lastDraft().favoritesOnly).toBe(true);
    });

    it("saves the draft and closes", () => {
        openFilterPanel(anchor, opts);
        box("Dropped").click();
        button("Save").click();
        expect(onSave.mock.calls[0]?.[0].excludes.status).toEqual(new Set(["Dropped"]));
        expect(onApply).not.toHaveBeenCalled();
        expect(panel).toThrow();
    });

    it("offers Delete instead of Save with a preset, and closes", () => {
        openFilterPanel(anchor, { ...opts, hasPreset: true });
        expect(() => button("Save")).toThrow();
        button("Delete").click();
        expect(onDelete).toHaveBeenCalledTimes(1);
        expect(panel).toThrow();
    });

    it("closes on a mousedown outside without applying, not on one inside", async () => {
        openFilterPanel(anchor, opts);
        await flush();
        panel().dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        expect(panel()).toBeTruthy();
        document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        expect(panel).toThrow();
        expect(onApply).not.toHaveBeenCalled();
    });

    it("closes through the handle and replaces an open panel", () => {
        const handle = openFilterPanel(anchor, opts);
        handle.close();
        expect(panel).toThrow();
        openFilterPanel(anchor, opts);
        openFilterPanel(anchor, opts);
        expect(document.body.querySelectorAll(".hoard-filter-panel")).toHaveLength(1);
    });

    it("sits under the anchor and stays inside a phone-width viewport", () => {
        vi.spyOn(anchor, "getBoundingClientRect").mockReturnValue({ left: 300, right: 360, top: 10, bottom: 40, width: 60, height: 30, x: 300, y: 10, toJSON: () => ({}) });
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
            const w = this.classList.contains("hoard-filter-panel") ? 240 : 60;
            return { left: 0, right: w, top: 0, bottom: 0, width: w, height: 0, x: 0, y: 0, toJSON: () => ({}) };
        });
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 });
        openFilterPanel(anchor, opts);
        expect(cssVar("--hoard-filter-panel-top")).toBe("44px");
        expect(cssVar("--hoard-filter-panel-left")).toBe("127px");
        vi.restoreAllMocks();
    });
});
