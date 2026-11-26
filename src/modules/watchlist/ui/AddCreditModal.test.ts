import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { searchCreditPool } from "../domain/creditPool";
import { type AddCreditOptions, AddCreditModal } from "./AddCreditModal";

const LIBRARY = [
    { director: ["Lana Wachowski"], cast: ["Keanu Reeves", "Hugo Weaving", "Keanu Reeves Jr"] },
    { director: [], cast: ["Keanu Reeves"] },
];

const modals: AddCreditModal[] = [];
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
});

function open(over: Partial<AddCreditOptions> = {}, fetched: string[] = []) {
    const onSave = vi.fn(() => Promise.resolve(true));
    const opts: AddCreditOptions = {
        field: "cast",
        staged: [],
        pool: (query, staged) => searchCreditPool(LIBRARY, "cast", query, [...fetched, ...staged]),
        onSave,
        phone: false,
        ...over,
    };
    const modal = new AddCreditModal({} as App, opts);
    modals.push(modal);
    modal.open();
    const el = modal.contentEl;
    const input = el.querySelector<HTMLInputElement>("input")!;
    const type = (text: string): void => {
        input.value = text;
        input.dispatchEvent(new Event("input"));
    };
    const key = (k: string): void => void input.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const rows = (): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>(".hoard-credit-dialog__result"));
    const chips = (): string[] => Array.from(el.querySelectorAll(".hoard-credit-dialog__chip-name")).map((c) => c.textContent ?? "");
    const save = el.querySelector<HTMLButtonElement>(".mod-cta")!;
    return { modal, el, input, type, key, rows, chips, save, onSave };
}

const isOpen = (m: AddCreditModal): boolean => document.body.contains(m.containerEl);
const pick = (row: HTMLElement): void => void row.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));

describe("AddCreditModal", () => {
    it("titles and explains the dialog by field", () => {
        const { modal, el } = open();
        expect(modal.titleEl.textContent).toBe("Add cast");
        expect(el.textContent).toContain("survive a refresh");
        expect(open({ field: "director" }).modal.titleEl.textContent).toBe("Add director");
    });

    it("asks for typing while the field is empty", () => {
        const { el, rows } = open();
        expect(rows()).toHaveLength(0);
        expect(el.querySelector(".hoard-credit-dialog__hint")?.textContent).toContain("Start typing");
    });

    it("leads with Add \"text\" unless a hit equals the text exactly", () => {
        const { type, rows } = open();
        type("keanu");
        expect(rows()[0]?.textContent).toContain('Add "keanu"');
        type("KEANU REEVES");
        expect(rows().map((r) => r.textContent)).toEqual([expect.stringContaining("Keanu Reeves"), expect.stringContaining("Keanu Reeves Jr")]);
    });

    it("shows the counts, edited field first", () => {
        const { type, rows } = open();
        type("hugo");
        expect(rows()[1]?.textContent).toContain("Cast in 1 title");
        const director = open({ field: "director", pool: (q, s) => searchCreditPool(LIBRARY, "director", q, s) });
        director.type("lana");
        expect(director.rows()[1]?.textContent).toContain("Director in 1 title");
    });

    it("greys out a name already on the title and cannot pick it", () => {
        const { type, rows, chips } = open({}, ["Hugo Weaving"]);
        type("hugo");
        const hit = rows().find((r) => r.textContent?.includes("Hugo Weaving"));
        expect(hit?.classList.contains("is-disabled")).toBe(true);
        expect(hit?.textContent).toContain("Already on this title");
        pick(hit!);
        expect(chips()).toEqual([]);
    });

    it("stages a click, clears the field and keeps the focus", () => {
        const { type, rows, chips, input } = open();
        document.body.appendChild(input);
        type("hugo");
        pick(rows()[1]!);
        expect(chips()).toEqual(["Hugo Weaving"]);
        expect(input.value).toBe("");
        expect(document.activeElement).toBe(input);
        type("hugo");
        expect(rows().find((r) => r.textContent?.includes("Hugo"))?.classList.contains("is-disabled")).toBe(true);
    });

    it("takes the first row on Enter, or the one chosen with the arrows", () => {
        const { type, key, chips } = open();
        type("keanu");
        key("Enter");
        expect(chips()).toEqual(["keanu"]);
        type("keanu");
        key("ArrowDown");
        key("Enter");
        expect(chips()).toEqual(["keanu", "Keanu Reeves"]);
        type("hug");
        key("ArrowDown");
        key("ArrowDown");
        key("ArrowUp");
        key("Enter");
        expect(chips()).toEqual(["keanu", "Keanu Reeves", "hug"]);
    });

    it("starts with the hand-added names; the button waits for a change", () => {
        const { chips, save } = open({ staged: ["Ann"] });
        expect(chips()).toEqual(["Ann"]);
        expect(save.disabled).toBe(true);
    });

    it("reads Add all (N) after additions and Save changes after a removal only", async () => {
        const { type, rows, save, el, onSave, modal } = open({ staged: ["Ann"] });
        type("hugo");
        pick(rows()[1]!);
        expect(save.textContent).toBe("Add all (1)");
        expect(save.disabled).toBe(false);
        el.querySelectorAll<HTMLElement>(".hoard-credit-dialog__chip-remove")[1]!.click();
        expect(save.disabled).toBe(true);
        el.querySelector<HTMLElement>(".hoard-credit-dialog__chip-remove")!.click();
        expect(save.textContent).toBe("Save changes");
        expect(save.disabled).toBe(false);
        save.click();
        await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith([]));
        await vi.waitFor(() => expect(isOpen(modal)).toBe(false));
    });

    it("stays open when saving fails", async () => {
        const failing = vi.fn(() => Promise.resolve(false));
        const { type, key, save, modal } = open({ onSave: failing });
        type("zed");
        key("Enter");
        save.click();
        await vi.waitFor(() => expect(failing).toHaveBeenCalledWith(["zed"]));
        await vi.waitFor(() => expect(save.disabled).toBe(false));
        expect(isOpen(modal)).toBe(true);
    });

    it("stacks the panes on the phone", () => {
        expect(open({ phone: true }).el.classList.contains("hoard-credit-dialog--phone")).toBe(true);
    });

    it("cancels without saving", () => {
        const { el, modal, onSave } = open();
        Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Cancel")!.click();
        expect(isOpen(modal)).toBe(false);
        expect(onSave).not.toHaveBeenCalled();
    });
});
