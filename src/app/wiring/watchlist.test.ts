import { describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { movie } from "../../modules/watchlist/domain/entryFakes";
import { onDataChanged } from "../../shared/services/changeSignal";
import { HOARD_VIEW_TYPE, HoardView } from "../HoardView";
import { startSettings } from "./settings";
import { registerWatchlistView, watchlistOpeners, wireWatchlist } from "./watchlist";

async function wire(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = new Plugin();
    const notify = vi.fn();
    const wired = wireWatchlist(Object.assign(plugin, { app: fake.app }), settings, notify);
    return { fake, settings, plugin, notify, ...wired };
}

describe("wireWatchlist", () => {
    it("creates the base file with the first entry, not before (settings R3)", async () => {
        const { fake, writer } = await wire();
        expect([...fake.files.keys()]).toEqual([]);
        await writer.create(movie({ name: "Smoke Manual Title", status: "Watching" }));
        expect([...fake.files.keys()].sort()).toEqual(["Hoard/Hoard.base", "Hoard/Movie/Smoke Manual Title.md"]);
    });

    it("reads the notes of a synced base's root once it is adopted (settings R4)", async () => {
        const { fake, reader } = await wire();
        const changed = vi.fn();
        const off = onDataChanged(changed);
        fake.externalWrite("Media/Series/Dark.md", "---\nName: Dark\n---\n");
        fake.externalWrite("Media/Hoard.base", 'filters:\n  and:\n    - file.inFolder("Media")\nhoard:\n  version: 1\n');
        await vi.waitFor(() => expect(reader.get("Series/Dark")?.name).toBe("Dark"));
        expect(fake.files.has("Hoard/Hoard.base")).toBe(false);
        await vi.waitFor(() => expect(changed).toHaveBeenCalled());
        off();
    });

    it("stops reader and writer through the plugin's cleanups", async () => {
        const { plugin, fake, reader } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        for (const cleanup of plugin.cleanups) cleanup();
        fake.externalDelete("Hoard/Movie/Heat.md");
        await new Promise((r) => setTimeout(r, 0));
        expect(reader.get("Movie/Heat")).toBeDefined();
    });
});

describe("registerWatchlistView", () => {
    async function registered(workspace: Record<string, unknown> = {}) {
        const { fake, settings, plugin, reader } = await wire({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n" });
        const ws = { getLeavesOfType: vi.fn(() => []), getLeaf: vi.fn(() => ({ setViewState: vi.fn(() => Promise.resolve()) })), revealLeaf: vi.fn(() => Promise.resolve()), ...workspace };
        const host = Object.assign(plugin, { app: { ...fake.app, workspace: ws } });
        registerWatchlistView(host as never, reader, settings.settings, watchlistOpeners());
        return { plugin, ws };
    }

    it("registers the view, the ribbon entry Hoard and the command Open panel (R1)", async () => {
        const { plugin } = await registered();
        expect([...plugin.views.keys()]).toEqual([HOARD_VIEW_TYPE]);
        expect(plugin.ribbonIcons.map((r) => [r.icon, r.title])).toEqual([["tv", "Hoard"]]);
        expect(plugin.commands.map((c) => [c.id, c.name])).toEqual([["open-panel", "Open panel"]]);
    });

    it("opens the view from the ribbon and from the command", async () => {
        const { plugin, ws } = await registered();
        plugin.ribbonIcons[0]?.callback();
        plugin.commands[0]?.callback?.();
        await vi.waitFor(() => expect(ws.revealLeaf).toHaveBeenCalledTimes(2));
        expect(ws.getLeaf).toHaveBeenCalledWith("tab");
    });

    it("logs a view that cannot be opened", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { plugin } = await registered({ revealLeaf: vi.fn(() => Promise.reject(new Error("gone"))) });
        plugin.commands[0]?.callback?.();
        await vi.waitFor(() => expect(error).toHaveBeenCalledWith("[Hoard] could not open the view", expect.any(Error)));
        error.mockRestore();
    });

    it("builds a view that shows the watchlist tab with the vault's entries", async () => {
        const { plugin } = await registered();
        const view = plugin.views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        expect(view.contentEl.querySelector(".hoard-watchlist")).not.toBeNull();
        expect(view.contentEl.querySelector(".hoard-card__title")?.textContent).toBe("Heat");
        await view.onClose();
    });
});

describe("watchlistOpeners", () => {
    it("are placeholders with the fixed signatures until the dialogs exist", () => {
        const openers = watchlistOpeners();
        expect([openers.openDetail("Movie/Heat"), openers.openEdit("Movie/Heat"), openers.openAdd()]).toEqual([undefined, undefined, undefined]);
    });
});
