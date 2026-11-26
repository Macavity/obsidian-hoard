import { describe, expect, it, vi } from "vitest";
import { chipsField } from "./ChipsInput";

function mount(values: string[] = [], suggestions: string[] = []) {
    const host = document.body.createDiv();
    const onChange = vi.fn();
    const handle = chipsField(host, { label: "Category", values, suggestions: () => suggestions, placeholder: "Add a category", onChange });
    const input = host.querySelector<HTMLInputElement>('input[aria-label="Category"]');
    if (!input) throw new Error("no input");
    const chips = (): string[] => Array.from(host.querySelectorAll(".hoard-chips__chip-text"), (c) => c.textContent ?? "");
    const shown = (): string[] => Array.from(host.querySelectorAll(".hoard-chips__suggestion"), (c) => c.textContent ?? "");
    const type = (text: string): void => {
        input.value = text;
        input.dispatchEvent(new Event("input"));
    };
    const key = (k: string): void => {
        input.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
    };
    return { host, input, handle, onChange, chips, shown, type, key };
}

describe("chipsField", () => {
    it("shows the values as chips in a labelled form row", () => {
        const { host, chips, input } = mount(["Noir", "Heist"]);
        expect(chips()).toEqual(["Noir", "Heist"]);
        expect(host.querySelector(".hoard-form__row .setting-item-name")?.textContent).toBe("Category");
        expect(input.placeholder).toBe("Add a category");
    });

    it("adds the typed text on Enter or comma, trimmed, once ignoring case", () => {
        const { type, key, chips, onChange, input } = mount(["Noir"]);
        type("  Heist ");
        key("Enter");
        expect(chips()).toEqual(["Noir", "Heist"]);
        expect(onChange).toHaveBeenLastCalledWith(["Noir", "Heist"]);
        expect(input.value).toBe("");
        type("noir");
        key(",");
        type("   ");
        key("Enter");
        expect(chips()).toEqual(["Noir", "Heist"]);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("adds the typed text when the field is left, and leaves Enter to an IME composition", () => {
        const { type, chips, input, onChange } = mount(["Noir"]);
        type("Hei");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true }));
        expect(chips()).toEqual(["Noir"]);
        type("Heist");
        input.dispatchEvent(new Event("blur"));
        expect(chips()).toEqual(["Noir", "Heist"]);
        input.dispatchEvent(new Event("blur"));
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("removes a chip by its button, and the last one by Backspace in the empty field", () => {
        const { host, key, chips, onChange } = mount(["Noir", "Heist", "Crime"]);
        host.querySelector<HTMLButtonElement>('[aria-label="Remove Noir"]')?.click();
        expect(chips()).toEqual(["Heist", "Crime"]);
        key("Backspace");
        expect(chips()).toEqual(["Heist"]);
        expect(onChange).toHaveBeenLastCalledWith(["Heist"]);
    });

    it("suggests used values that match and are not chosen yet; a pick adds it", () => {
        const { host, input, type, shown, chips } = mount(["Noir"], ["Crime", "Heist", "Noir", "Cringe"]);
        expect(shown()).toEqual([]);
        input.dispatchEvent(new Event("focus"));
        expect(shown()).toEqual(["Crime", "Heist", "Cringe"]);
        type("CR");
        expect(shown()).toEqual(["Crime", "Cringe"]);
        host.querySelector<HTMLElement>(".hoard-chips__suggestion")?.dispatchEvent(new MouseEvent("mousedown"));
        expect(chips()).toEqual(["Noir", "Crime"]);
        expect(shown()).toEqual(["Heist", "Cringe"]);
        input.dispatchEvent(new Event("blur"));
        expect(shown()).toEqual([]);
    });

    it("leaves nothing behind once destroyed", () => {
        const { host, handle } = mount(["Noir"]);
        handle.destroy();
        expect(host.childElementCount).toBe(0);
    });
});
