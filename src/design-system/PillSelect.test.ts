import { Menu } from "../../test/__mocks__/obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type PillSelectOptions, renderPillSelect } from "./PillSelect";

/** A custom property as set through setCssProps. */
const cssVar = (el: Element | null | undefined, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

const OPTIONS = [
    { value: "Watching", label: "Watching", color: "#111111" },
    { value: "Dropped", label: "Dropped", color: "#222222" },
    { value: "", label: "None", color: "" },
];

function setup(over: Partial<PillSelectOptions> = {}) {
    const host = document.body.createDiv();
    const onPick = vi.fn();
    const pill = renderPillSelect(host, { text: "Watching", color: "#111111", label: "Status", options: OPTIONS, selected: "Watching", onPick, ...over });
    return { host, pill, onPick };
}

const shownMenu = (): Menu => {
    const menu = Menu.lastShown;
    if (!menu) throw new Error("no menu shown");
    return menu;
};

afterEach(() => {
    document.body.empty();
    Menu.lastShown = null;
});

describe("renderPillSelect", () => {
    it("draws a labelled pill in its colour", () => {
        const { host, pill } = setup({ cls: "x-status" });
        expect(host.querySelector("button.hoard-pill.x-status")).toBe(pill);
        expect(pill.textContent).toBe("Watching");
        expect(pill.getAttribute("aria-label")).toBe("Status: Watching");
        expect(cssVar(pill, "--hoard-pill-color")).toBe("#111111");
        expect(pill.classList.contains("hoard-pill--muted")).toBe(false);
    });

    it("draws a pill without colour muted", () => {
        const { pill } = setup({ text: "No priority", color: "" });
        expect(pill.classList.contains("hoard-pill--muted")).toBe(true);
        expect(cssVar(pill, "--hoard-pill-color")).toBe("");
    });

    it("opens a menu under the pill with every option, the selected one checked", () => {
        const { pill } = setup();
        pill.click();
        const menu = shownMenu();
        expect(menu.items.map((i) => i.title)).toEqual(["Watching", "Dropped", "None"]);
        expect(menu.items.map((i) => i.checked)).toEqual([true, false, false]);
        expect(menu.position).not.toBeNull();
        expect(menu.native).toBe(false);
        const dots = menu.items.map((i) => cssVar(i.titleEl.querySelector<HTMLElement>(".hoard-pill__dot"), "--hoard-pill-color"));
        expect(dots).toEqual(["#111111", "#222222", ""]);
    });

    it("reports the picked option and nothing before", () => {
        const { pill, onPick } = setup();
        pill.click();
        expect(onPick).not.toHaveBeenCalled();
        shownMenu().items[1]?.trigger();
        expect(onPick).toHaveBeenCalledWith("Dropped");
    });

    it("calls no onPick and keeps the text when the menu is closed without a pick (detail-view R3)", () => {
        const { pill, onPick } = setup();
        pill.click();
        shownMenu().hide();
        expect(Menu.lastShown).toBeNull();
        expect(onPick).not.toHaveBeenCalled();
        expect(pill.textContent).toBe("Watching");
    });
});
