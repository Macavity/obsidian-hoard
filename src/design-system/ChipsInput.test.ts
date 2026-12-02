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
    it("removes a chip on a click on its × while text is typed, keeping the text", () => {
        const { host, input, type, chips, onChange } = mount(["Noir", "Heist"]);
        input.focus();
        type("Drama");
        const remove = host.querySelector<HTMLButtonElement>(".hoard-chips__remove");
        if (!remove) throw new Error("no remove button");
        const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
        remove.dispatchEvent(down);
        expect(down.defaultPrevented).toBe(true);
        // what a browser does on a mousedown that is not prevented: the field loses the focus before the click
        if (!down.defaultPrevented) input.blur();
        remove.click();
        expect(chips()).toEqual(["Heist"]);
        expect(onChange).toHaveBeenLastCalledWith(["Heist"]);
        expect(input.value).toBe("Drama");
    });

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

    it("with restrict, adds only suggestions, in their spelling", () => {
        const onChange = vi.fn();
        const host = document.createElement("div");
        chipsField(host, { label: "Platform", values: [], suggestions: () => ["Netflix"], restrict: true, onChange });
        const input = host.querySelector("input") as HTMLInputElement;
        input.value = "netflix";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        input.value = "Plex";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenLastCalledWith(["Netflix"]);
        expect(input.value).toBe("");
    });

    it("with restrict, free text left in the field on blur is discarded and cleared", () => {
        const onChange = vi.fn();
        const host = document.createElement("div");
        chipsField(host, { label: "Platform", values: [], suggestions: () => ["Netflix"], restrict: true, onChange });
        const input = host.querySelector("input") as HTMLInputElement;
        input.value = "Plex";
        input.dispatchEvent(new Event("blur"));
        expect(input.value).toBe("");
        expect(onChange).not.toHaveBeenCalled();
    });

    it("with restrict, clicking a suggestion adds it", () => {
        const onChange = vi.fn();
        const host = document.createElement("div");
        chipsField(host, { label: "Platform", values: [], suggestions: () => ["Netflix"], restrict: true, onChange });
        const input = host.querySelector("input") as HTMLInputElement;
        input.dispatchEvent(new Event("focus"));
        host.querySelector<HTMLElement>(".hoard-chips__suggestion")?.dispatchEvent(new MouseEvent("mousedown"));
        expect(onChange).toHaveBeenLastCalledWith(["Netflix"]);
    });

    describe("labelOf", () => {
        const labelOf = (v: string): string => (v === "Print" ? "Gedruckt" : v);
        const mountLabelled = (values: string[] = []) => {
            const onChange = vi.fn();
            const host = document.createElement("div");
            chipsField(host, { label: "Platform", values, suggestions: () => ["Print", "Kindle"], restrict: true, labelOf, onChange });
            const input = host.querySelector("input") as HTMLInputElement;
            const shown = (): string[] => Array.from(host.querySelectorAll(".hoard-chips__suggestion"), (c) => c.textContent ?? "");
            return { host, input, onChange, shown };
        };

        it("shows chips and suggestions through the label", () => {
            const { host, input, shown } = mountLabelled(["Print"]);
            expect(host.querySelector(".hoard-chips__chip-text")?.textContent).toBe("Gedruckt");
            expect(host.querySelector('[aria-label="Remove Gedruckt"]')).not.toBeNull();
            input.dispatchEvent(new Event("focus"));
            expect(shown()).toEqual(["Kindle"]);
        });

        it("filters suggestions by value or label", () => {
            const { input, shown } = mountLabelled();
            input.dispatchEvent(new Event("focus"));
            input.value = "gedr";
            input.dispatchEvent(new Event("input"));
            expect(shown()).toEqual(["Gedruckt"]);
            input.value = "pri";
            input.dispatchEvent(new Event("input"));
            expect(shown()).toEqual(["Gedruckt"]);
        });

        it("adds the stored name when a label or the value is typed", () => {
            const { input, onChange } = mountLabelled();
            input.value = "gedruckt";
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
            expect(onChange).toHaveBeenLastCalledWith(["Print"]);
            input.value = "kindle";
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
            expect(onChange).toHaveBeenLastCalledWith(["Print", "Kindle"]);
        });
    });

    it("colours chips through colorOf", () => {
        const host = document.createElement("div");
        chipsField(host, { label: "Platform", values: ["Netflix"], suggestions: () => [], colorOf: () => "#E50914", onChange: vi.fn() });
        expect((host.querySelector(".hoard-chips__list > *") as HTMLElement).getAttribute("style")).toContain("--hoard-chip-color: #E50914");
    });
});
