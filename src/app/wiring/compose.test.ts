import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plugin as ObsidianPlugin } from "obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { compose } from "./compose";

function host(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const plugin = Object.assign(new Plugin(), { app: fake.app }) as unknown as ObsidianPlugin;
    return { fake, plugin };
}

afterEach(() => {
    Notice.shown.length = 0;
    vi.restoreAllMocks();
});

describe("compose", () => {
    it("starts on layout ready without creating anything, and unloads cleanly", async () => {
        const { fake, plugin } = host();
        const composition = compose(plugin);
        await composition.unload();
        expect([...fake.files.keys()]).toEqual([]);
        expect(Notice.shown).toEqual([]);
    });

    it("registers the settings tab once the settings are loaded", async () => {
        const { plugin } = host();
        await compose(plugin).unload();
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
    });

    it("registers the Hoard view and its command once the notes are read", async () => {
        const { plugin } = host();
        await compose(plugin).unload();
        expect([...(plugin as unknown as Plugin).views.keys()]).toEqual(["hoard-view"]);
        expect((plugin as unknown as Plugin).commands.map((c) => c.id)).toEqual(["open-panel"]);
    });

    it("shows a notice for a base without a folder filter", async () => {
        const { plugin } = host({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard: the folder filter in Hoard.base was not found; the base view may list other notes."]);
    });

    it("shows one notice and logs when the notes cannot be loaded", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getFiles").mockImplementation(() => { throw new Error("io"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        expect(error).toHaveBeenCalled();
    });
});
