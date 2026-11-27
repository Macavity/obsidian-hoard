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
    it("holds exactly the fetch of missing totals", () => {
        const group = maintenanceGroup(ctx, { fetchMissingTotals: vi.fn() });
        expect(group.heading).toBe("Maintenance");
        expect(group.items?.map((i) => ("name" in i ? i.name : undefined))).toEqual(["Fetch missing source data"]);
    });

    it("fetches missing totals through the app", () => {
        const fetchMissingTotals = vi.fn();
        const group = maintenanceGroup(ctx, { fetchMissingTotals });
        const def = group.items?.find((i) => "name" in i && i.name === "Fetch missing source data");
        if (!def || !("render" in def) || !def.render) throw new Error("no totals row");
        const setting = new Setting(document.createElement("div"));
        def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
        setting.controlEl.querySelector("button")?.click();
        expect(fetchMissingTotals).toHaveBeenCalledTimes(1);
    });
});
