import { describe, expect, it, vi } from "vitest";
import type { Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { Setting } from "../../../../test/__mocks__/obsidian";
import { defaultSettings } from "../domain/defaults";
import { type AgentSkillsStatus, agentsGroup } from "./agentRows";
import { ControlBindings } from "./controls";
import type { RowContext } from "./rowContext";

const ctx: RowContext = {
    settings: { get: () => defaultSettings(), onChange: () => () => undefined },
    controls: new ControlBindings(),
    save: () => Promise.resolve(),
    refresh: () => undefined,
};

function mount(statuses: AgentSkillsStatus[], installSkills = vi.fn(() => Promise.resolve())) {
    const queue = [...statuses];
    const skillsStatus = vi.fn(() => Promise.resolve(queue.shift() ?? "missing"));
    const group = agentsGroup(ctx, { installSkills, skillsStatus });
    const def = group.items?.[0];
    if (!def || !("render" in def) || !def.render) throw new Error("no agents row");
    const setting = new Setting(document.createElement("div"));
    def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    const button = setting.controlEl.querySelector("button") as HTMLButtonElement;
    return { group, setting, button, installSkills, skillsStatus };
}

describe("agentsGroup", () => {
    it("is the Agents group with one row", () => {
        const { group } = mount([]);
        expect(group.heading).toBe("Agents");
        expect(group.items).toHaveLength(1);
    });

    it.each([
        ["missing", "Not installed.", "Install Hoard Agent Skills"],
        ["current", "Installed and up to date.", "Install Hoard Agent Skills"],
        ["outdated", "Installed, an update is available.", "Update Hoard Agent Skills"],
    ] as const)("shows the %s status", async (status, desc, label) => {
        const { setting, button } = mount([status]);
        await vi.waitFor(() => expect(setting.descEl.textContent).toContain(desc));
        expect(button.textContent).toBe(label);
    });

    it("opens the dialog on click and reads the status again once it closed", async () => {
        let close = (): void => undefined;
        const installSkills = vi.fn(() => new Promise<void>((resolve) => (close = resolve)));
        const { setting, button, skillsStatus } = mount(["missing", "outdated"], installSkills);
        await vi.waitFor(() => expect(skillsStatus).toHaveBeenCalledTimes(1));
        button.click();
        expect(installSkills).toHaveBeenCalledTimes(1);
        expect(skillsStatus).toHaveBeenCalledTimes(1);
        close();
        await vi.waitFor(() => expect(button.textContent).toBe("Update Hoard Agent Skills"));
        expect(setting.descEl.textContent).toContain("Installed, an update is available.");
    });

    it("keeps the row when the status cannot be read", async () => {
        const skillsStatus = vi.fn(() => Promise.reject(new Error("x")));
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const def = agentsGroup(ctx, { installSkills: () => Promise.resolve(), skillsStatus }).items?.[0];
        if (!def || !("render" in def) || !def.render) throw new Error("no row");
        const setting = new Setting(document.createElement("div"));
        def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
        await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
        expect(setting.descEl.textContent).toContain("Not installed.");
    });
});
