import { afterEach, describe, expect, it, vi } from "vitest";
import type { Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { Setting } from "../../../../test/__mocks__/obsidian";
import { setLanguage } from "../../../shared/i18n";
import { defaultSettings } from "../domain/defaults";
import type { HoardSettings } from "../domain/model";
import { ControlBindings } from "./controls";
import { kindCategoriesGroup } from "./kindCategoryRows";
import type { RowContext } from "./rowContext";

function setup(change: Partial<HoardSettings> = {}) {
    const settings: HoardSettings = { ...defaultSettings(), ...change };
    const save = vi.fn((mutate: (s: HoardSettings) => void, _opts?: { debounce?: boolean }) => {
        mutate(settings);
        return Promise.resolve();
    });
    const ctx: RowContext = { settings: { get: () => settings, onChange: () => () => undefined }, controls: new ControlBindings(), save, refresh: () => undefined };
    return { group: kindCategoriesGroup(ctx), settings, save };
}

function input(group: ReturnType<typeof kindCategoriesGroup>, name: string): HTMLInputElement {
    const def = group.items?.find((i) => "name" in i && i.name === name);
    if (!def || !("render" in def) || !def.render) throw new Error(`no row ${name}`);
    const setting = new Setting(document.createElement("div"));
    def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    const el = setting.controlEl.querySelector("input");
    if (!el) throw new Error("no input");
    return el;
}

afterEach(() => {
    setLanguage("en");
});

describe("kindCategoriesGroup", () => {
    it("explains the mapping and lists one field per source kind", () => {
        const { group } = setup();
        expect(group.heading).toBe("Category per source kind");
        const names = group.items?.map((i) => ("name" in i ? i.name : ""));
        expect(names).toEqual(["Prefilled when you add a comic from a source", "Manga", "Manhwa", "Manhua", "One-shot", "Doujinshi", "Comic", "Graphic novel", "Webcomic", "Comic strip"]);
        const intro = group.items?.[0];
        expect(intro && "desc" in intro ? intro.desc : "").toMatch(/does not change the comics you already have/);
    });

    it("shows the stored category and saves the trimmed text, debounced; empty means none", () => {
        const { group, settings, save } = setup({ sourceKindCategories: { ...defaultSettings().sourceKindCategories, Manhwa: "Webtoon" } });
        const manhwa = input(group, "Manhwa");
        expect(manhwa.value).toBe("Webtoon");
        expect(manhwa.placeholder).toBe("No category");
        manhwa.value = "  Korean ";
        manhwa.dispatchEvent(new Event("input"));
        expect(settings.sourceKindCategories.Manhwa).toBe("Korean");
        expect(save).toHaveBeenCalledWith(expect.any(Function), { debounce: true });
        manhwa.value = "";
        manhwa.dispatchEvent(new Event("input"));
        expect(settings.sourceKindCategories.Manhwa).toBe("");
    });

    it("speaks German", () => {
        setLanguage("de");
        const { group } = setup();
        expect(group.heading).toBe("Category je Source kind");
        expect(input(group, "Manga").placeholder).toBe("Keine Category");
    });
});
