import { afterEach, describe, expect, it, vi } from "vitest";
import type { Setting as ObsidianSetting, SettingDefinitionItem, SettingDefinitionList, SettingGroup } from "obsidian";
import { Notice, Setting } from "../../../../test/__mocks__/obsidian";
import { setLanguage } from "../../../shared/i18n";
import { defaultSettings } from "../domain/defaults";
import type { HoardSettings } from "../domain/model";
import { ControlBindings } from "./controls";
import { platformGroups } from "./platformRows";
import type { RowContext } from "./rowContext";

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function setup(change: Partial<HoardSettings> = {}) {
    const settings: HoardSettings = { ...defaultSettings(), ...change };
    const refresh = vi.fn();
    const save = vi.fn((mutate: (s: HoardSettings) => void) => {
        mutate(settings);
        return Promise.resolve();
    });
    const ctx: RowContext = { settings: { get: () => settings, onChange: () => () => undefined }, controls: new ControlBindings(), save, refresh };
    return { ctx, groups: platformGroups(ctx), settings, refresh };
}

function rowOf(list: SettingDefinitionList, name: string): SettingDefinitionItem {
    const hit = list.items?.find((i) => "name" in i && i.name === name);
    if (!hit) throw new Error(`no row ${name}`);
    return hit;
}

function controlKey(list: SettingDefinitionList, name: string): string {
    const control = (rowOf(list, name) as { control?: { key: string } }).control;
    if (!control) throw new Error(`no control on ${name}`);
    return control.key;
}

function render(list: SettingDefinitionList, name: string): Setting {
    const def = rowOf(list, name) as { render?: (s: ObsidianSetting, g: SettingGroup) => void };
    const setting = new Setting(document.createElement("div"));
    def.render?.(setting as unknown as ObsidianSetting, {} as SettingGroup);
    return setting;
}

async function apply(ctx: RowContext, key: string, value: unknown): Promise<void> {
    const mutate = ctx.controls.mutation(key, value);
    if (mutate) await ctx.save(mutate);
}

afterEach(() => {
    Notice.shown.length = 0;
    setLanguage("en");
});

const list = (groups: ReturnType<typeof platformGroups>, i: number): SettingDefinitionList => groups[i] as SettingDefinitionList;

async function flip(setting: Setting, on: boolean): Promise<void> {
    const box = setting.controlEl.querySelector<HTMLInputElement>("input[type=\"checkbox\"]");
    if (!box) throw new Error("no toggle");
    box.checked = on;
    box.dispatchEvent(new Event("change"));
    await tick();
}

describe("platformGroups", () => {
    it("has per owner a list and a group", () => {
        const { groups } = setup();
        expect(groups.map((g) => g.type)).toEqual(["list", "group", "list", "group"]);
        expect([list(groups, 0).heading, list(groups, 2).heading]).toEqual(["Watch platforms", "Read platforms"]);
    });

    it("keeps the switches and the add row out of the delete list", () => {
        const { groups } = setup({ watchPlatforms: [{ name: "Netflix", color: "#E50914" }] });
        expect(list(groups, 0).items?.map((i) => (i as { name: string }).name)).toEqual(["Netflix"]);
        expect(list(groups, 0).emptyState).toBe("No platforms yet. Switch one on below or add your own.");
        const names = (groups[1] as SettingDefinitionList).items?.map((i) => (i as { name: string }).name) ?? [];
        expect(names).toContain("Netflix");
        expect(names).toContain("Add own platform");
    });

    it("turns a catalog platform on with its brand colour and off again, refreshing each time", async () => {
        const { groups, settings, refresh } = setup();
        const toggle = render(groups[1] as SettingDefinitionList, "Netflix");
        await flip(toggle, true);
        expect(settings.watchPlatforms).toEqual([{ name: "Netflix", color: "#E50914" }]);
        expect(refresh).toHaveBeenCalledTimes(1);
        await flip(toggle, false);
        expect(settings.watchPlatforms).toEqual([]);
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it("shows a catalog switch on for an active platform", () => {
        const { groups } = setup({ watchPlatforms: [{ name: "Netflix", color: "#E50914" }] });
        const box = render(groups[1] as SettingDefinitionList, "Netflix").controlEl.querySelector<HTMLInputElement>("input[type=\"checkbox\"]");
        expect(box?.checked).toBe(true);
    });

    it("lists active platforms with a colour each and recolours one", async () => {
        const { ctx, groups, settings } = setup({ readPlatforms: [{ name: "Kindle", color: "#FF9900" }] });
        const key = controlKey(list(groups, 2), "Kindle");
        expect(ctx.controls.read(key, settings)).toBe("#FF9900");
        await apply(ctx, key, "#123456");
        expect(settings.readPlatforms).toEqual([{ name: "Kindle", color: "#123456" }]);
    });

    it("shows catalog names translated", () => {
        setLanguage("de");
        const { groups } = setup();
        expect(() => rowOf(groups[1] as SettingDefinitionList, "Physische Medien")).not.toThrow();
    });

    it("deletes any platform from the list, catalog ones too, and refreshes", async () => {
        const { groups, settings, refresh } = setup({ readPlatforms: [{ name: "Kindle", color: "#FF9900" }, { name: "Own", color: "#123456" }] });
        list(groups, 2).onDelete?.(1);
        await tick();
        expect(settings.readPlatforms.map((p) => p.name)).toEqual(["Kindle"]);
        list(groups, 2).onDelete?.(0);
        await tick();
        expect(settings.readPlatforms).toEqual([]);
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it("adds an own platform, trimmed; rejects a taken name with a notice and ignores an empty one", async () => {
        const { groups, settings } = setup({ watchPlatforms: [{ name: "Netflix", color: "#E50914" }] });
        const group = groups[1] as SettingDefinitionList;
        const add = async (name: string, color: string): Promise<void> => {
            const setting = render(group, "Add own platform");
            const text = setting.controlEl.querySelector<HTMLInputElement>("input[type=\"text\"]");
            const picker = setting.controlEl.querySelector<HTMLInputElement>("input[type=\"color\"]");
            if (!text || !picker) throw new Error("no inputs");
            text.value = name;
            text.dispatchEvent(new Event("input"));
            picker.value = color;
            picker.dispatchEvent(new Event("input"));
            setting.controlEl.querySelector("button")?.click();
            await tick();
        };
        await add(" Plex ", "#112233");
        await add("netflix", "#000000");
        await add("  ", "#000000");
        await add("physical media", "#445566");
        expect(settings.watchPlatforms).toEqual([{ name: "Netflix", color: "#E50914" }, { name: "Plex", color: "#112233" }, { name: "Physical media", color: "#445566" }]);
        expect(Notice.shown).toEqual(['"netflix" already exists.']);
    });
});
