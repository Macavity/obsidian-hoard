import { describe, expect, it, vi } from "vitest";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { LocalStore } from "../../shared/storage/LocalStore";
import { storedSeasonFolds } from "./seasonFolds";

async function setup(ui: Record<string, unknown> = {}) {
    const plugin = new Plugin();
    plugin.data = { version: 1, ui };
    const local = new LocalStore(plugin);
    await local.load();
    return { plugin, folds: storedSeasonFolds(local) };
}

const stored = (plugin: Plugin): unknown => (plugin.data as { ui: Record<string, unknown> }).ui;

describe("storedSeasonFolds", () => {
    it("keeps the collapsed seasons per entry and drops the key when none is collapsed", async () => {
        const { plugin, folds } = await setup();
        expect(folds.get("Series/Dark")).toEqual([]);
        folds.set("Series/Dark", [0, 2]);
        await vi.waitFor(() => expect(stored(plugin)).toEqual({ "collapsedSeasons:Series/Dark": [0, 2] }));
        expect(folds.get("Series/Dark")).toEqual([0, 2]);
        folds.set("Series/Dark", []);
        await vi.waitFor(() => expect(stored(plugin)).toEqual({}));
    });

    it("reads anything but season indices as none", async () => {
        const { folds } = await setup({ "collapsedSeasons:A": "x", "collapsedSeasons:B": [1, -1, 1.5, "2", 3] });
        expect(folds.get("A")).toEqual([]);
        expect(folds.get("B")).toEqual([1, 3]);
    });

    it("moves the state with a rename and deletes it with a removal", async () => {
        const { plugin, folds } = await setup({ "collapsedSeasons:Series/Dark": [1], "collapsedSeasons:Series/Heat": [0] });
        folds.renamed("Series/Dark", "Series/Dark (2017)");
        folds.removed("Series/Heat");
        await vi.waitFor(() => expect(stored(plugin)).toEqual({ "collapsedSeasons:Series/Dark (2017)": [1] }));
    });

    it("logs a save that fails", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { plugin, folds } = await setup();
        vi.spyOn(plugin, "saveData").mockReturnValueOnce(Promise.reject(new Error("disk")));
        folds.set("A", [0]);
        await vi.waitFor(() => expect(log).toHaveBeenCalled());
        log.mockRestore();
    });
});
