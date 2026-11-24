import { describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { movie } from "../../modules/watchlist/domain/entryFakes";
import { onDataChanged } from "../../shared/services/changeSignal";
import { startSettings } from "./settings";
import { wireWatchlist } from "./watchlist";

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
