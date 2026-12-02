import { afterEach, describe, expect, it, vi } from "vitest";
import { toIsoDate } from "../shared/domain/date";
import { type DatePickerOptions, createDatePicker } from "./DatePicker";

/** A custom property as set through setCssProps. */
const cssVar = (el: Element | null | undefined, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

const panel = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".hoard-date-picker__panel");
const all = (sel: string): HTMLElement[] => Array.from(panel()?.querySelectorAll<HTMLElement>(sel) ?? []);
const month = (): string => panel()?.querySelector(".hoard-date-picker__month")?.textContent ?? "";
const footer = (i: number): HTMLElement => {
    const btn = all(".hoard-date-picker__footer button")[i];
    if (!btn) throw new Error("no footer button");
    return btn;
};
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

function setup(value: string, over: Partial<DatePickerOptions> = {}) {
    const parent = document.body.createDiv();
    const onChange = vi.fn();
    const handle = createDatePicker(parent, { value, format: "european", label: "Started", onChange, ...over });
    const type = (text: string, how: "change" | "enter" = "change"): void => {
        handle.inputEl.value = text;
        if (how === "enter") handle.inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        else handle.inputEl.dispatchEvent(new Event("change"));
    };
    return { handle, onChange, parent, input: handle.inputEl, type };
}

afterEach(() => {
    document.body.empty();
    vi.restoreAllMocks();
});

describe("date picker field", () => {
    it("shows a value saved elsewhere without a change, clears the error and keeps a typed error otherwise", () => {
        const { handle, input, onChange, type } = setup("");
        handle.setValue("2026-11-25");
        expect(input.value).toBe("25/11/2026");
        type("nonsense");
        handle.setValue("2026-11-25");
        expect(input.value).toBe("nonsense");
        handle.setValue("");
        expect(input.value).toBe("");
        expect(input.classList.contains("hoard-date-picker__input--error")).toBe(false);
        handle.setValue("Spring 2020");
        expect(input.value).toBe("Spring 2020");
        expect(onChange).not.toHaveBeenCalled();
    });

    it("shows the stored date in the format of the settings, with the format as placeholder", () => {
        expect(setup("2026-03-05").input.value).toBe("05/03/2026");
        expect(setup("2026-03-05", { format: "american" }).input.value).toBe("03/05/2026");
        const iso = setup("", { format: "iso" }).input;
        expect(iso.value).toBe("");
        expect(iso.placeholder).toBe("YYYY-MM-DD");
        expect(iso.getAttribute("aria-label")).toBe("Started");
    });

    it("has no today button next to the field (R7)", () => {
        const { parent } = setup("");
        expect(parent.querySelectorAll("button")).toHaveLength(0);
    });

    it("commits typed text in the format on Enter (R7)", () => {
        const { input, onChange, type } = setup("");
        type("5.3.2026", "enter");
        expect(onChange).toHaveBeenCalledWith("2026-03-05");
        expect(input.value).toBe("05/03/2026");
    });

    it("marks an impossible date with the expected format and reports nothing (R7)", () => {
        const { input, onChange, type } = setup("2026-01-10");
        type("31/02/2026");
        expect(onChange).not.toHaveBeenCalled();
        expect(input.classList.contains("hoard-date-picker__input--error")).toBe(true);
        expect(input.title).toBe("Expected format: DD/MM/YYYY");
        type("01/02/2026");
        expect(onChange).toHaveBeenCalledWith("2026-02-01");
        expect(input.classList.contains("hoard-date-picker__input--error")).toBe(false);
        expect(input.title).toBe("");
    });

    it("clears on empty text", () => {
        const { onChange, type } = setup("2026-01-10");
        type("  ");
        expect(onChange).toHaveBeenCalledWith("");
    });

    it("reads year-first text as ISO only when lenient (R8)", () => {
        const strict = setup("");
        strict.type("2027-05-01");
        expect(strict.onChange).not.toHaveBeenCalled();
        const lenient = setup("", { lenient: true });
        lenient.type("2027-05-01");
        expect(lenient.onChange).toHaveBeenCalledWith("2027-05-01");
        lenient.type("1/5/2027");
        expect(lenient.onChange).toHaveBeenLastCalledWith("2027-05-01");
    });

    it("shows old free text as written and opens the calendar on today without a selection", () => {
        const { input } = setup("Spring 2020");
        expect(input.value).toBe("Spring 2020");
        input.click();
        expect(all(".is-selected")).toHaveLength(0);
        expect(all(".is-today")).toHaveLength(1);
    });
});

describe("date picker calendar", () => {
    it("opens on the month of the date with the day selected", () => {
        const { input } = setup("2024-02-15");
        input.click();
        expect(month()).toBe("February 2024");
        const days = all(".hoard-date-picker__day");
        expect(days).toHaveLength(29);
        expect(days.filter((d) => d.classList.contains("is-selected")).map((d) => d.textContent)).toEqual(["15"]);
    });

    it("starts weeks on Monday, on Sunday in the American format", () => {
        const eu = setup("2024-02-15");
        eu.input.click();
        expect(all(".hoard-date-picker__weekdays span")[0]?.textContent).toBe("Mon");
        // 1 February 2024 is a Thursday
        expect(all(".hoard-date-picker__padding")).toHaveLength(3);
        eu.handle.destroy();
        const us = setup("2024-02-15", { format: "american" });
        us.input.click();
        expect(all(".hoard-date-picker__weekdays span")[0]?.textContent).toBe("Sun");
        expect(all(".hoard-date-picker__padding")).toHaveLength(4);
    });

    it("steps months across year ends", () => {
        const { input } = setup("2024-01-10");
        input.click();
        all(".hoard-date-picker__nav")[0]?.click();
        expect(month()).toBe("December 2023");
        all(".hoard-date-picker__nav")[1]?.click();
        all(".hoard-date-picker__nav")[1]?.click();
        expect(month()).toBe("February 2024");
        expect(panel()).not.toBeNull();
    });

    it("commits a clicked day and closes", () => {
        const { input, onChange } = setup("2024-02-15");
        input.click();
        all(".hoard-date-picker__day")[9]?.click();
        expect(onChange).toHaveBeenCalledWith("2024-02-10");
        expect(input.value).toBe("10/02/2024");
        expect(panel()).toBeNull();
    });

    it("sets today with Today, also over a set date, and empties with Clear (R7)", () => {
        const { input, onChange } = setup("2020-01-01");
        input.click();
        expect(all(".is-today")).toHaveLength(0);
        footer(0).click();
        const today = toIsoDate(new Date());
        expect(onChange).toHaveBeenLastCalledWith(today);
        expect(panel()).toBeNull();
        input.click();
        expect(all(".is-today.is-selected")).toHaveLength(1);
        footer(1).click();
        expect(onChange).toHaveBeenLastCalledWith("");
        expect(input.value).toBe("");
        expect(panel()).toBeNull();
    });

    it("closes on a second click into the field and on a click outside, without a change", async () => {
        const { input, onChange } = setup("2024-02-15");
        input.click();
        input.click();
        expect(panel()).toBeNull();
        input.click();
        await tick();
        panel()?.click();
        expect(panel()).not.toBeNull();
        document.body.click();
        expect(panel()).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("closes on Escape, keeps the key from the dialog and focuses the field", () => {
        const { input, parent } = setup("2024-02-15");
        const dialog = vi.fn();
        parent.addEventListener("keydown", dialog);
        input.click();
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(panel()).toBeNull();
        expect(dialog).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(input);
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
        expect(dialog).toHaveBeenCalledTimes(1);
    });

    it("closes on Enter in the field", () => {
        const { input } = setup("2024-02-15");
        input.click();
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        expect(panel()).toBeNull();
    });

    it("follows scrolling and closes once the field is gone", () => {
        const { input, parent } = setup("2024-02-15");
        input.click();
        expect(cssVar(panel(), "--hoard-date-picker-top")).not.toBe("");
        document.dispatchEvent(new Event("scroll"));
        expect(panel()).not.toBeNull();
        parent.remove();
        window.dispatchEvent(new Event("resize"));
        expect(panel()).toBeNull();
    });

    it("flips above the field without room below and stays inside the left edge", () => {
        const { input } = setup("2024-02-15");
        vi.spyOn(input, "getBoundingClientRect").mockReturnValue({ top: 700, bottom: 720, left: -50, right: 100, width: 150, height: 20, x: -50, y: 700, toJSON: () => ({}) });
        vi.spyOn(window, "innerHeight", "get").mockReturnValue(768);
        input.click();
        expect(parseFloat(cssVar(panel(), "--hoard-date-picker-top") ?? "")).toBeLessThan(700);
        expect(parseFloat(cssVar(panel(), "--hoard-date-picker-left") ?? "")).toBe(8);
    });

    it("stays below when it fits neither way", () => {
        const { input } = setup("2024-02-15");
        vi.spyOn(input, "getBoundingClientRect").mockReturnValue({ top: 50, bottom: 70, left: 10, right: 100, width: 90, height: 20, x: 10, y: 50, toJSON: () => ({}) });
        vi.spyOn(window, "innerHeight", "get").mockReturnValue(300);
        input.click();
        expect(parseFloat(cssVar(panel(), "--hoard-date-picker-top") ?? "")).toBe(74);
    });

    it("measures and follows the window of its document, not the main window", () => {
        const { input, handle } = setup("2024-02-15");
        const popout = Object.assign(new EventTarget(), { innerHeight: 400, innerWidth: 600 });
        const real = Object.getOwnPropertyDescriptor(document, "defaultView");
        Object.defineProperty(document, "defaultView", { configurable: true, get: () => popout });
        try {
            vi.spyOn(window, "innerHeight", "get").mockReturnValue(1000);
            const rect = vi.spyOn(input, "getBoundingClientRect").mockReturnValue({ top: 350, bottom: 370, left: 10, right: 100, width: 90, height: 20, x: 10, y: 350, toJSON: () => ({}) });
            input.click();
            expect(parseFloat(cssVar(panel(), "--hoard-date-picker-top"))).toBeLessThan(350);
            rect.mockReturnValue({ top: 50, bottom: 70, left: 10, right: 100, width: 90, height: 20, x: 10, y: 50, toJSON: () => ({}) });
            window.dispatchEvent(new Event("resize"));
            expect(parseFloat(cssVar(panel(), "--hoard-date-picker-top"))).toBeLessThan(350);
            popout.dispatchEvent(new Event("resize"));
            expect(parseFloat(cssVar(panel(), "--hoard-date-picker-top"))).toBe(74);
            const off = vi.spyOn(popout, "removeEventListener");
            handle.destroy();
            expect(off).toHaveBeenCalledWith("resize", expect.any(Function));
            expect(panel()).toBeNull();
        } finally {
            if (real) Object.defineProperty(document, "defaultView", real);
            else delete (document as { defaultView?: unknown }).defaultView;
        }
    });

    it("destroy closes the calendar", () => {
        const { input, handle } = setup("2024-02-15");
        input.click();
        handle.destroy();
        expect(panel()).toBeNull();
    });
});
