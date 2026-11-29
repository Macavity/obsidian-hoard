import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type GapRow, type GapsModalSpec, openGapsModal } from "./GapsModal";

const app = {} as App;
const modal = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".modal");
    if (!el) throw new Error("no modal open");
    return el;
};
const q = <T extends HTMLElement = HTMLElement>(sel: string): T | null => modal().querySelector<T>(sel);
const all = (sel: string): HTMLElement[] => Array.from(modal().querySelectorAll<HTMLElement>(sel));
const button = (text: string): HTMLButtonElement | undefined => all("button").find((b) => b.textContent === text) as HTMLButtonElement | undefined;

const row = (id: string, category: GapRow["category"], settingsHint = false): GapRow => ({ id, title: `T-${id}`, kind: "Film", reason: `R-${id}`, category, settingsHint });

function open(initial: GapRow[]) {
    let rows = initial;
    let listener: (() => void) | undefined;
    const unsubscribe = vi.fn(() => {
        listener = undefined;
    });
    const onOpenEntry = vi.fn();
    const onFill = vi.fn();
    const onOpenSettings = vi.fn();
    const spec: GapsModalSpec = {
        rows: () => rows,
        onChange: (cb) => {
            listener = cb;
            return unsubscribe;
        },
        onOpenEntry,
        onFill,
        onOpenSettings,
        texts: { title: "Missing data", fillableHeading: "Can be filled", elsewhereHeading: "Fill elsewhere", fill: (n) => `Fill ${n}`, openSettings: "Open settings", empty: "Nothing missing" },
    };
    const m = openGapsModal(app, spec);
    return {
        onOpenEntry,
        onFill,
        onOpenSettings,
        modal: m,
        unsubscribe,
        change(next: GapRow[]) {
            rows = next;
            listener?.();
        },
        hasListener: () => listener !== undefined,
    };
}

afterEach(() => document.body.empty());

describe("openGapsModal", () => {
    it("shows title, both groups with headings and one row per entry", () => {
        open([row("a", "fillable"), row("b", "elsewhere")]);
        expect(q(".modal-title")?.textContent).toBe("Missing data");
        expect(all(".hoard-gaps__heading").map((h) => h.textContent)).toEqual(["Can be filled", "Fill elsewhere"]);
        expect(all(".hoard-gaps__row").map((r) => r.textContent)).toEqual(["T-aFilmR-a", "T-bFilmR-b"]);
    });

    it("omits an empty group", () => {
        open([row("b", "elsewhere")]);
        expect(all(".hoard-gaps__heading").map((h) => h.textContent)).toEqual(["Fill elsewhere"]);
        expect(button("Fill 0")).toBeUndefined();
    });

    it("shows the empty text without rows", () => {
        open([]);
        expect(q(".hoard-gaps__empty")?.textContent).toBe("Nothing missing");
        expect(all(".hoard-gaps__row")).toHaveLength(0);
    });

    it("opens the entry and closes on row click", () => {
        const { onOpenEntry, modal: m } = open([row("a", "fillable")]);
        const close = vi.spyOn(m, "close");
        all(".hoard-gaps__row")[0]!.click();
        expect(onOpenEntry).toHaveBeenCalledWith("a");
        expect(close).toHaveBeenCalled();
    });

    it("fills the fillable ids only", () => {
        const { onFill } = open([row("a", "fillable"), row("b", "elsewhere"), row("c", "fillable")]);
        button("Fill 2")!.click();
        expect(onFill).toHaveBeenCalledWith(["a", "c"]);
    });

    it("counts entries, not gaps, and passes each fillable id once", () => {
        const { onFill } = open([row("a", "fillable"), { ...row("a", "fillable"), kind: "Cover" }, row("c", "fillable")]);
        expect(all(".hoard-gaps__row")).toHaveLength(3);
        button("Fill 2")!.click();
        expect(onFill).toHaveBeenCalledWith(["a", "c"]);
    });

    it("shows the settings button only when a row has a settings hint", () => {
        open([row("a", "fillable")]);
        expect(button("Open settings")).toBeUndefined();
        document.body.empty();
        const { onOpenSettings } = open([row("a", "elsewhere", true)]);
        button("Open settings")!.click();
        expect(onOpenSettings).toHaveBeenCalled();
    });

    it("renders again on change", () => {
        const h = open([row("a", "fillable")]);
        h.change([row("x", "elsewhere"), row("y", "elsewhere")]);
        expect(all(".hoard-gaps__row")).toHaveLength(2);
        expect(all(".hoard-gaps__heading").map((e) => e.textContent)).toEqual(["Fill elsewhere"]);
    });

    it("unsubscribes on close", () => {
        const h = open([row("a", "fillable")]);
        expect(h.hasListener()).toBe(true);
        h.modal.close();
        expect(h.unsubscribe).toHaveBeenCalledTimes(1);
    });
});
