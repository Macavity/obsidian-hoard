import { describe, expect, it, vi } from "vitest";
import type { Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { Setting } from "../../../../test/__mocks__/obsidian";
import { defaultSettings } from "../domain/defaults";
import { ControlBindings } from "./controls";
import { maintenanceGroup } from "./maintenanceRows";
import type { RowContext } from "./rowContext";

const ctx: RowContext = {
    settings: { get: () => defaultSettings(), onChange: () => () => undefined },
    controls: new ControlBindings(),
    save: () => Promise.resolve(),
    refresh: () => undefined,
};

describe("maintenanceGroup", () => {
    it("rewrites all note properties through the app", () => {
        const rewriteAll = vi.fn();
        const group = maintenanceGroup(ctx, { rewriteAll, fetchMissingTotals: vi.fn() });
        expect(group.heading).toBe("Maintenance");
        const def = group.items?.find((i) => "name" in i && i.name === "Rewrite all note properties");
        if (!def || !("render" in def) || !def.render) throw new Error("no rewrite row");
        const setting = new Setting(document.createElement("div"));
        def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
        expect(setting.descEl.textContent).toContain("Date Modified stay as they are");
        const button = setting.controlEl.querySelector("button");
        expect(button?.textContent).toBe("Rewrite properties");
        button?.click();
        expect(rewriteAll).toHaveBeenCalledTimes(1);
    });

    it("fetches missing totals through the app", () => {
        const fetchMissingTotals = vi.fn();
        const group = maintenanceGroup(ctx, { rewriteAll: vi.fn(), fetchMissingTotals });
        const def = group.items?.find((i) => "name" in i && i.name === "Fetch missing totals");
        if (!def || !("render" in def) || !def.render) throw new Error("no totals row");
        const setting = new Setting(document.createElement("div"));
        def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
        setting.controlEl.querySelector("button")?.click();
        expect(fetchMissingTotals).toHaveBeenCalledTimes(1);
    });
});
