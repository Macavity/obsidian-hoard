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

describe("platformGroups", () => {
    it("has a watch and a read group", () => {
        const { groups } = setup();
        expect(groups.map((g) => g.heading)).toEqual(["Watch platforms", "Read platforms"]);
    });

    it("turns a catalog platform on with its brand colour and off again", async () => {
        const { ctx, groups, settings } = setup();
        const key = controlKey(groups[0] as SettingDefinitionList, "Netflix");
        await apply(ctx, key, true);
        expect(settings.watchPlatforms).toEqual([{ name: "Netflix", color: "#E50914" }]);
        await apply(ctx, key, false);
        expect(settings.watchPlatforms).toEqual([]);
        expect(ctx.controls.read(key, settings)).toBe(false);
    });

    it("lists active platforms with a colour each and recolours one", async () => {
        const { ctx, groups, settings } = setup({ readPlatforms: [{ name: "Kindle", color: "#FF9900" }] });
        const key = controlKey(groups[1] as SettingDefinitionList, "Kindle");
        expect(ctx.controls.read(key, settings)).toBe("#FF9900");
        await apply(ctx, key, "#123456");
        expect(settings.readPlatforms).toEqual([{ name: "Kindle", color: "#123456" }]);
    });

    it("shows catalog names translated", () => {
        setLanguage("de");
        const { groups } = setup();
        expect(() => rowOf(groups[0] as SettingDefinitionList, "Physische Medien")).not.toThrow();
    });

    it("deletes only own platforms from the list", async () => {
        const { groups, settings, refresh } = setup({ readPlatforms: [{ name: "Kindle", color: "#FF9900" }, { name: "Own", color: "#123456" }] });
        const list = groups[1] as SettingDefinitionList;
        list.onDelete?.(0);
        list.onDelete?.(1);
        await tick();
        expect(settings.readPlatforms.map((p) => p.name)).toEqual(["Kindle"]);
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("adds an own platform, trimmed; rejects a taken name with a notice and ignores an empty one", async () => {
        const { groups, settings } = setup({ watchPlatforms: [{ name: "Netflix", color: "#E50914" }] });
        const list = groups[0] as SettingDefinitionList;
        const add = async (name: string, color: string): Promise<void> => {
            const setting = render(list, "Add own platform");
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
        expect(settings.watchPlatforms).toEqual([{ name: "Netflix", color: "#E50914" }, { name: "Plex", color: "#112233" }]);
        expect(Notice.shown).toEqual(['"netflix" already exists.']);
    });
});
