import { describe, expect, it, vi } from "vitest";
import { renderGapIcons } from "./GapIcons";

vi.mock("obsidian", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    setIcon: (el: HTMLElement, icon: string) => el.setAttribute("data-icon", icon),
    setTooltip: (el: HTMLElement, tip: string) => el.setAttribute("data-tooltip", tip),
}));

const texts = { fillable: (n: number) => `${n} can be filled`, elsewhere: (n: number) => `${n} missing elsewhere` };

function setup() {
    const parent = document.createElement("div");
    const onOpen = vi.fn();
    const icons = renderGapIcons(parent, texts, onOpen);
    const [fillable, elsewhere] = Array.from(icons.el.querySelectorAll("button")) as [HTMLButtonElement, HTMLButtonElement];
    return { parent, onOpen, icons, fillable, elsewhere };
}

describe("renderGapIcons", () => {
    it("shows only the fillable warning with its count", () => {
        const { icons, fillable, elsewhere } = setup();
        icons.set({ fillable: 3, elsewhere: 0 });
        expect(icons.el.hidden).toBe(false);
        expect(fillable.hidden).toBe(false);
        expect(fillable.textContent).toBe("3");
        expect(fillable.getAttribute("aria-label")).toBe("3 can be filled");
        expect(fillable.getAttribute("data-icon")).toBe("alert-triangle");
        expect(elsewhere.hidden).toBe(true);
    });

    it("shows only the elsewhere info with its count", () => {
        const { icons, fillable, elsewhere } = setup();
        icons.set({ fillable: 0, elsewhere: 5 });
        expect(fillable.hidden).toBe(true);
        expect(elsewhere.hidden).toBe(false);
        expect(elsewhere.textContent).toBe("5");
        expect(elsewhere.getAttribute("aria-label")).toBe("5 missing elsewhere");
        expect(elsewhere.getAttribute("data-icon")).toBe("info");
    });

    it("hides the whole element when both are 0", () => {
        const { icons } = setup();
        icons.set({ fillable: 0, elsewhere: 0 });
        expect(icons.el.hidden).toBe(true);
    });

    it("is hidden before the first set", () => {
        expect(setup().icons.el.hidden).toBe(true);
    });

    it("opens on a click of either button", () => {
        const { icons, fillable, elsewhere, onOpen } = setup();
        icons.set({ fillable: 1, elsewhere: 1 });
        fillable.click();
        elsewhere.click();
        expect(onOpen).toHaveBeenCalledTimes(2);
    });
});
