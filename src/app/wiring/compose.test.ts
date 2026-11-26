import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plugin as ObsidianPlugin } from "obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { HOARD_VIEW_TYPE, type HoardView } from "../HoardView";
import { compose } from "./compose";

function host(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const plugin = Object.assign(new Plugin(), { app: fake.app }) as unknown as ObsidianPlugin;
    return { fake, plugin };
}

afterEach(() => {
    Notice.shown.length = 0;
    Notice.durations.length = 0;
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

    it("keeps the settings tab when wiring the sources fails", async () => {
        const { fake, plugin } = host();
        Object.defineProperty(fake.app, "secretStorage", { get: () => { throw new Error("no secrets"); } });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(error).toHaveBeenCalled();
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
    });

    it("registers the Hoard view and its command once the notes are read", async () => {
        const { plugin } = host();
        await compose(plugin).unload();
        expect([...(plugin as unknown as Plugin).views.keys()]).toEqual(["hoard-view"]);
        expect((plugin as unknown as Plugin).commands.map((c) => c.id)).toEqual(["open-panel", "add-title"]);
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

    it("still registers an empty view, its ribbon entry and command when the settings cannot start", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getFiles").mockImplementation(() => { throw new Error("io"); });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        const p = plugin as unknown as Plugin;
        expect([...p.views.keys()]).toEqual(["hoard-view"]);
        expect(p.commands.map((c) => c.id)).toEqual(["open-panel", "add-title"]);
        expect(p.ribbonIcons).toHaveLength(1);
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        const view = p.views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        expect(view.contentEl.querySelector(".hoard-card")).toBeNull();
        view.contentEl.querySelector<HTMLElement>(".hoard-watchlist__add")?.click();
        expect(Notice.shown).toHaveLength(2);
        p.commands.find((c) => c.id === "add-title")?.callback?.();
        await vi.waitFor(() => expect(Notice.shown).toHaveLength(3));
        await view.onClose();
    });

    it("keeps the view and the settings tab when reading the notes fails (entries-from-notes G10)", async () => {
        const { fake, plugin } = host();
        vi.spyOn(fake.app.vault, "getMarkdownFiles").mockImplementation(() => { throw new Error("io"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        expect(error).toHaveBeenCalledTimes(1);
        expect([...(plugin as unknown as Plugin).views.keys()]).toEqual(["hoard-view"]);
        expect((plugin as unknown as Plugin).settingTabs).toHaveLength(1);
    });

    it("shows a lasting notice when the device data comes from a newer plugin version (settings G12)", async () => {
        const { plugin } = host();
        (plugin as unknown as Plugin).data = { version: 2, ui: {} };
        await compose(plugin).unload();
        expect(Notice.shown).toEqual(["Hoard: data.json was written by a newer plugin version. Device settings are not saved until you update."]);
        expect(Notice.durations).toEqual([0]);
    });

    it("writes pending episode edits on unload (careful-writing R6)", async () => {
        const { plugin } = host();
        const flush = vi.spyOn(WatchlistWriter.prototype, "flush");
        const composition = compose(plugin);
        await vi.waitFor(() => expect((plugin as unknown as Plugin).views.size).toBe(1));
        expect(flush).not.toHaveBeenCalled();
        await composition.unload();
        expect(flush).toHaveBeenCalledTimes(1);
    });
});
