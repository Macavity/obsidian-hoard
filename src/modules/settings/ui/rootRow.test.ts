import { describe, expect, it, vi } from "vitest";
import type { Setting as ObsidianSetting, SettingGroup } from "obsidian";
import { Setting } from "../../../../test/__mocks__/obsidian";
import { defaultSettings } from "../domain/defaults";
import { ControlBindings } from "./controls";
import { foldersGroup } from "./behaviourRows";
import type { RowContext } from "./rowContext";
import type { RootActions } from "./rootRow";

function mount(root = "Hoard", move: RootActions["move"] = vi.fn(() => Promise.resolve())) {
    const refresh = vi.fn();
    const ctx: RowContext = {
        settings: { get: () => defaultSettings(), onChange: () => () => undefined },
        controls: new ControlBindings(),
        save: () => Promise.resolve(),
        refresh,
    };
    const folderInput = vi.fn();
    const group = foldersGroup(ctx, { root: () => root, move }, folderInput);
    const def = group.items?.find((i) => "name" in i && i.name === "Root folder");
    if (!def || !("render" in def) || !def.render) throw new Error("no root row");
    const setting = new Setting(document.createElement("div"));
    def.render(setting as unknown as ObsidianSetting, {} as SettingGroup);
    const input = setting.controlEl.querySelector("input");
    const button = setting.controlEl.querySelector("button");
    if (!input || !button) throw new Error("no controls");
    const type = (value: string): void => {
        input.value = value;
        input.dispatchEvent(new Event("input"));
    };
    return { input, button, type, move, refresh, folderInput, group };
}

describe("root folder row", () => {
    it("comes first in the folders group", () => {
        const { group } = mount();
        expect(group.items?.map((i) => ("name" in i ? i.name : undefined))).toEqual(["Root folder", "Auto-create folders"]);
    });

    it("shows the root, the vault root as /, and hands the input to the folder picker", () => {
        expect(mount().input.value).toBe("Hoard");
        const { input, folderInput } = mount("");
        expect(input.value).toBe("/");
        expect(folderInput).toHaveBeenCalledWith(input);
    });

    it("enables Move only for another, non-empty folder", () => {
        const { button, type } = mount();
        expect(button.disabled).toBe(true);
        type("Library");
        expect(button.disabled).toBe(false);
        type("  ");
        expect(button.disabled).toBe(true);
        type("Hoard");
        expect(button.disabled).toBe(true);
    });

    it("moves to the trimmed target and draws the tab again", async () => {
        const { button, type, move, refresh } = mount();
        type(" Referenzen/Media ");
        button.click();
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
        expect(move).toHaveBeenCalledWith("Referenzen/Media");
    });

    it("draws the tab again when the move throws", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const move = vi.fn(() => Promise.reject(new Error("x")));
        const { button, type, refresh } = mount("Hoard", move);
        type("Library");
        button.click();
        await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });
});
