import { afterEach, describe, expect, it, vi } from "vitest";
import { startInlineEdit } from "./inlineEdit";

function setup(value = "Dark") {
    const host = document.body.createDiv();
    host.createEl("h2", { text: value });
    const onDone = vi.fn();
    const input = startInlineEdit(host, { value, cls: "x-input", label: "Title", onDone });
    return { host, input, onDone };
}

const key = (el: HTMLElement, k: string): KeyboardEvent => {
    const evt = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
    el.dispatchEvent(evt);
    return evt;
};

afterEach(() => document.body.empty());

describe("startInlineEdit", () => {
    it("replaces the host's content with a focused, selected input holding the value", () => {
        const { host, input } = setup();
        expect(host.children).toHaveLength(1);
        expect(input.value).toBe("Dark");
        expect(input.className).toBe("x-input");
        expect(input.getAttribute("aria-label")).toBe("Title");
        expect(document.activeElement).toBe(input);
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, 4]);
    });

    it("commits the trimmed text on Enter, once even when a blur follows", () => {
        const { input, onDone } = setup();
        input.value = "  Dark (2017) ";
        const evt = key(input, "Enter");
        input.dispatchEvent(new FocusEvent("blur"));
        expect(evt.defaultPrevented).toBe(true);
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledWith("Dark (2017)");
    });

    it("commits on blur, once when blur fires repeatedly", () => {
        const { input, onDone } = setup();
        input.value = "Other";
        input.dispatchEvent(new FocusEvent("blur"));
        input.dispatchEvent(new FocusEvent("blur"));
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledWith("Other");
    });

    it("discards on Escape without letting the key reach the dialog, even if a blur follows", () => {
        const { host, input, onDone } = setup();
        const outer = vi.fn();
        host.addEventListener("keydown", outer);
        input.value = "Changed";
        key(input, "Escape");
        input.dispatchEvent(new FocusEvent("blur"));
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledWith(null);
        expect(outer).not.toHaveBeenCalled();
    });

    it("ignores other keys", () => {
        const { input, onDone } = setup();
        key(input, "a");
        expect(onDone).not.toHaveBeenCalled();
    });
});
