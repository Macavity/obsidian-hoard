import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderSearchBox, type SearchBoxOptions } from "./SearchBox";

vi.mock("obsidian", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    setIcon: (el: HTMLElement, icon: string) => el.setAttribute("data-icon", icon),
    setTooltip: (el: HTMLElement, tip: string) => el.setAttribute("data-tooltip", tip),
}));

const host = document.createElement("div");
const onInput = vi.fn();
const onHelp = vi.fn();
const opts = (over: Partial<SearchBoxOptions> = {}): SearchBoxOptions => ({
    value: "",
    placeholder: "Search titles",
    clearLabel: "Clear search",
    helpLabel: "Search help",
    onInput,
    onHelp,
    ...over,
});
const input = (el: HTMLElement): HTMLInputElement => el.querySelector("input") as HTMLInputElement;
const clear = (el: HTMLElement): HTMLButtonElement => el.querySelector(".hoard-search__clear") as HTMLButtonElement;
const type = (el: HTMLElement, text: string): void => {
    input(el).value = text;
    input(el).dispatchEvent(new Event("input"));
};

beforeEach(() => {
    vi.useFakeTimers();
    onInput.mockClear();
    onHelp.mockClear();
    document.body.appendChild(host);
});
afterEach(() => {
    vi.useRealTimers();
    host.empty();
    host.remove();
});

describe("renderSearchBox", () => {
    it("renders placeholder, initial value and labelled buttons", () => {
        const box = renderSearchBox(host, opts({ value: "dark" }));
        expect(box.el.parentElement).toBe(host);
        expect(input(box.el).placeholder).toBe("Search titles");
        expect(input(box.el).value).toBe("dark");
        expect(clear(box.el).getAttribute("aria-label")).toBe("Clear search");
        expect(box.el.querySelector(".hoard-search__help")?.getAttribute("aria-label")).toBe("Search help");
    });

    it("reports input after the debounce and clears at once", () => {
        const box = renderSearchBox(host, opts());
        type(box.el, "dark");
        expect(onInput).not.toHaveBeenCalled();
        vi.advanceTimersByTime(249);
        expect(onInput).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onInput).toHaveBeenLastCalledWith("dark");
        clear(box.el).click();
        expect(onInput).toHaveBeenLastCalledWith("");
    });

    it("reports only the last of several keystrokes", () => {
        const box = renderSearchBox(host, opts({ debounceMs: 100 }));
        type(box.el, "d");
        vi.advanceTimersByTime(60);
        type(box.el, "da");
        vi.advanceTimersByTime(60);
        expect(onInput).not.toHaveBeenCalled();
        vi.advanceTimersByTime(40);
        expect(onInput).toHaveBeenCalledTimes(1);
        expect(onInput).toHaveBeenCalledWith("da");
    });

    it("shows the clear button only with text", () => {
        const box = renderSearchBox(host, opts());
        expect(clear(box.el).classList.contains("is-visible")).toBe(false);
        type(box.el, "x");
        expect(clear(box.el).classList.contains("is-visible")).toBe(true);
        type(box.el, "");
        expect(clear(box.el).classList.contains("is-visible")).toBe(false);
        expect(renderSearchBox(host, opts({ value: "a" })).el.querySelector(".is-visible")).not.toBeNull();
    });

    it("clear empties, focuses, cancels a pending report", () => {
        const box = renderSearchBox(host, opts());
        type(box.el, "dark");
        clear(box.el).click();
        expect(input(box.el).value).toBe("");
        expect(document.activeElement).toBe(input(box.el));
        expect(clear(box.el).classList.contains("is-visible")).toBe(false);
        vi.advanceTimersByTime(500);
        expect(onInput).toHaveBeenCalledTimes(1);
    });

    it("set() replaces the text without reporting", () => {
        const box = renderSearchBox(host, opts());
        box.set("dark");
        expect(input(box.el).value).toBe("dark");
        expect(clear(box.el).classList.contains("is-visible")).toBe(true);
        vi.advanceTimersByTime(500);
        expect(onInput).not.toHaveBeenCalled();
    });

    it("destroy() drops a pending report", () => {
        const box = renderSearchBox(host, opts());
        type(box.el, "dark");
        box.destroy();
        vi.advanceTimersByTime(500);
        expect(onInput).not.toHaveBeenCalled();
    });

    it("help button calls onHelp", () => {
        const box = renderSearchBox(host, opts());
        (box.el.querySelector(".hoard-search__help") as HTMLButtonElement).click();
        expect(onHelp).toHaveBeenCalledTimes(1);
    });
});
