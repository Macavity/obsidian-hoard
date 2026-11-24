import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { SHARED_SETTING_KEYS } from "../../modules/settings/domain/defaults";
import type { Notify } from "../../shared/storage/storageTypes";
import { startSettings } from "./settings";

const tick = (): Promise<unknown> => new Promise((r) => setTimeout(r, 0));

async function start(files: Record<string, string> = {}, notify: Notify = vi.fn()) {
    const fake = createFakeApp(files);
    const wired = await startSettings(fake.app.vault,{ parse, stringify }, () => undefined, notify);
    return { fake, wired, paths: () => [...fake.files.keys()].sort() };
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("startSettings", () => {
    it("does not create the base file on load, only on the first change (R3)", async () => {
        const { fake, wired, paths } = await start();
        expect(paths()).toEqual([]);
        expect(fake.app.vault.getAbstractFileByPath("Hoard")).toBeNull();
        await wired.settings.update((s) => { s.halfStarRatings = true; });
        const src = fake.files.get("Hoard/Hoard.base") ?? "";
        expect(src).toContain("halfStarRatings: true");
        expect(src).toContain('- file.inFolder("Hoard")');
        expect(src).toContain("name: All");
        // a new base holds every setting, defaults included
        const block = (parse(src) as { hoard: Record<string, unknown> }).hoard;
        expect(Object.keys(block).sort()).toEqual(["version", ...SHARED_SETTING_KEYS].sort());
        expect(block.version).toBe(1);
    });

    it("creates the base on the first write of another module", async () => {
        const { fake, wired } = await start();
        await wired.store.ensureBase();
        expect(fake.files.get("Hoard/Hoard.base")).toContain("cardTextStyle: under");
    });

    it("adopts a synced file instead of creating its own (R4)", async () => {
        const { wired, paths } = await start({ "Media/Hoard.base": 'filters:\n  and:\n    - file.inFolder("Media")\nhoard:\n  version: 1\n  cardSize: -1\n' });
        expect(wired.settings.get().cardSize).toBe(-1);
        expect(wired.layout().root).toBe("Media");
        await wired.settings.update((s) => { s.cardSize = 1; });
        expect(paths()).toEqual(["Media/Hoard.base"]);
    });

    it("adopts a base that syncs in after the start (R4)", async () => {
        const { fake, wired, paths } = await start();
        const rootChanged = vi.fn();
        const settingsChanged = vi.fn();
        wired.onRootChanged(rootChanged);
        wired.settings.onChange(settingsChanged);
        fake.externalWrite("Media/Hoard.base", 'filters:\n  and:\n    - file.inFolder("Media")\nhoard:\n  version: 1\n  dateFormat: iso\n');
        await vi.waitFor(() => expect(rootChanged).toHaveBeenCalledTimes(1));
        expect(wired.layout().root).toBe("Media");
        expect(wired.settings.get().dateFormat).toBe("iso");
        expect(settingsChanged).toHaveBeenCalled();
        await wired.settings.update((s) => { s.cardSize = 1; });
        expect(paths()).toEqual(["Media/Hoard.base"]);
        expect(fake.files.get("Media/Hoard.base")).toContain("cardSize: 1");
        await wired.unload();
    });

    it("logs a failed adoption instead of throwing", async () => {
        const { fake, wired } = await start();
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const rootChanged = vi.fn();
        wired.onRootChanged(rootChanged);
        vi.spyOn(wired.store, "load").mockRejectedValue(new Error("io"));
        fake.externalWrite("Media/Hoard.base", "hoard:\n  version: 1\n");
        await vi.waitFor(() => expect(error).toHaveBeenCalled());
        await tick();
        expect(rootChanged).not.toHaveBeenCalled();
    });

    it("reports a base without a folder filter, and fixes one that points elsewhere", async () => {
        const missing = await start({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        expect(missing.wired.filterMissing).toBe(true);
        const wrong = await start({ "Hoard/Hoard.base": 'filters:\n  and:\n    - file.inFolder("Old")\nhoard:\n  version: 1\n' });
        expect(wrong.wired.filterMissing).toBe(false);
        expect(wrong.fake.files.get("Hoard/Hoard.base")).toContain('file.inFolder("Hoard")');
        const fresh = await start();
        expect(fresh.wired.filterMissing).toBe(false);
    });

    it("creates the root and type folders at start when asked to (R17)", async () => {
        const base = 'filters:\n  and:\n    - file.inFolder("Hoard")\nhoard:\n  version: 1\n';
        const off = await start({ "Hoard/Hoard.base": base, "Hoard/Series/Dark.md": "" });
        expect(off.fake.app.vault.getAbstractFileByPath("Hoard/Movie")).toBeNull();
        const on = await start({ "Hoard/Hoard.base": `${base}  autoCreateFolders: true\n`, "Hoard/Series/Dark.md": "" });
        expect(on.fake.app.vault.getAbstractFileByPath("Hoard/Movie")).not.toBeNull();
        expect(on.fake.app.vault.getAbstractFileByPath("Hoard/Anime")).not.toBeNull();
    });

    it("saves a pending change on unload and stops watching the base", async () => {
        vi.useFakeTimers();
        const { fake, wired } = await start({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        await wired.settings.update((s) => { s.cardSize = 3; }, { debounce: true });
        await wired.unload();
        expect(fake.files.get("Hoard/Hoard.base")).toContain("cardSize: 3");
        const cb = vi.fn();
        wired.settings.onChange(cb);
        fake.externalWrite("Hoard/Hoard.base", "hoard:\n  version: 1\n  cardSize: -3\n");
        await vi.advanceTimersByTimeAsync(10);
        expect(cb).not.toHaveBeenCalled();
    });
});
