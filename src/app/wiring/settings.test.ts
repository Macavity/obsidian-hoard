import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import type { Plugin as ObsidianPlugin } from "obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { HoardSettingsTab } from "../../modules/settings/ui/SettingsTab";
import { SHARED_SETTING_KEYS } from "../../modules/settings/domain/defaults";
import type { Notify } from "../../shared/storage/storageTypes";
import { VaultLayout } from "../../shared/storage/VaultLayout";
import { LocalStore } from "../../shared/storage/LocalStore";
import type { SourcesActions } from "../../modules/settings/ui/sourceRows";
import { agentActions, lazyAgentActions, lazyMaintenanceActions, lazyRootActions, lazySourcesActions, registerSettingsTab, startSettings } from "./settings";
import { storedSeasonFolds } from "./seasonFolds";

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
    it("reads and writes the settings of a base with another name (#33)", async () => {
        const { fake, wired } = await start({ "Media/Movies.base": "hoard:\n  version: 1\n  halfStarRatings: true\n" });
        expect(wired.layout().root).toBe("Media");
        expect(wired.layout().basePath).toBe("Media/Movies.base");
        expect(wired.settings.get().halfStarRatings).toBe(true);
        await wired.settings.update((s) => { s.dateFormat = "iso"; });
        expect(fake.files.get("Media/Movies.base")).toContain("dateFormat: iso");
        expect(fake.files.has("Media/Hoard.base")).toBe(false);
    });

    it("keeps the settings when the base is renamed in place, without a rescan (#33)", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": "hoard:\n  version: 1\n  halfStarRatings: true\n" });
        const rescan = vi.fn();
        wired.onRootChanged(rescan);
        const file = fake.app.vault.getAbstractFileByPath("Hoard/Hoard.base");
        if (!file) throw new Error("no base");
        await fake.app.fileManager.renameFile(file, "Hoard/Movies.base");
        await wired.relocate();
        expect(wired.layout().basePath).toBe("Hoard/Movies.base");
        expect(wired.settings.get().halfStarRatings).toBe(true);
        expect(rescan).not.toHaveBeenCalled();
        await wired.settings.update((s) => { s.dateFormat = "iso"; });
        expect(fake.files.get("Hoard/Movies.base")).toContain("dateFormat: iso");
    });

    it("defers the base when the renamed base is deleted, and creates Hoard.base on the next write (#33)", async () => {
        const { fake, wired } = await start({ "Media/Movies.base": "hoard:\n  version: 1\n  halfStarRatings: true\n" });
        fake.externalDelete("Media/Movies.base");
        await vi.waitFor(() => expect(wired.settings.get().halfStarRatings).toBe(false));
        expect(wired.layout().root).toBe("Media");
        await wired.settings.update((s) => { s.dateFormat = "iso"; });
        expect(fake.files.get("Media/Hoard.base")).toContain("dateFormat: iso");
    });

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

    it("shows a second device the half stars, a priority colour and the date format after the base syncs (settings R1)", async () => {
        const a = await start({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        const b = await startSettings(a.fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
        await a.wired.settings.update((s) => {
            s.halfStarRatings = true;
            s.dateFormat = "iso";
            const high = s.priorities.find((p) => p.name === "High");
            if (high) high.color = "#123456";
        });
        const written = a.fake.files.get("Hoard/Hoard.base") ?? "";
        // device B only knows the file content that arrived by sync
        const device = createFakeApp({ "Hoard/Hoard.base": "hoard:\n  version: 1\n" });
        const other = await startSettings(device.app.vault, { parse, stringify }, () => undefined, vi.fn());
        device.externalWrite("Hoard/Hoard.base", written);
        await vi.waitFor(() => expect(other.settings.get().dateFormat).toBe("iso"));
        expect(other.settings.get().halfStarRatings).toBe(true);
        expect(other.settings.get().priorities.find((p) => p.name === "High")?.color).toBe("#123456");
        await vi.waitFor(() => expect(b.settings.get().dateFormat).toBe("iso"));
        expect(b.settings.get().halfStarRatings).toBe(true);
        await Promise.all([a.wired.unload(), b.unload(), other.unload()]);
    });

    it("leaves the base byte-identical when a season is collapsed (settings R1)", async () => {
        const base = 'filters:\n  and:\n    - file.inFolder("Hoard")\nhoard:\n  version: 1\n  cardSize: 1\n';
        const { fake } = await start({ "Hoard/Hoard.base": base });
        const plugin = new Plugin();
        const local = new LocalStore(plugin);
        await local.load();
        storedSeasonFolds(local).set("Hoard/Series/Dark.md", [0]);
        await vi.waitFor(() => expect(JSON.stringify(plugin.data)).toContain("collapsedSeasons"));
        expect(fake.files.get("Hoard/Hoard.base")).toBe(base);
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

    it("starts when a folder appears while it is being created, and with the base in the vault root", async () => {
        const fake = createFakeApp({ "Hoard.base": 'filters:\n  and:\n    - file.inFolder("/")\nhoard:\n  version: 1\n  autoCreateFolders: true\n' });
        const createFolder = vi.spyOn(fake.app.vault, "createFolder").mockRejectedValueOnce(new Error("Folder already exists."));
        const wired = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
        expect(wired.layout().root).toBe("");
        expect(createFolder.mock.calls.map(([path]) => path)).toEqual(["Movie", "Series", "Anime", "Comics", "Books"]);
        expect(fake.app.vault.getAbstractFileByPath("Series")).not.toBeNull();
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

describe("relocate", () => {
    const base = (root: string) => `filters:\n  and:\n    - file.inFolder("${root}")\nhoard:\n  version: 1\n  halfStarRatings: true\n`;
    const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await tick(); };

    it("follows a moved base: new layout, filter rewritten, one rescan", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard") });
        const rescan = vi.fn(); wired.onRootChanged(rescan);
        fake.externalRename("Hoard/Hoard.base", "Library/Hoard.base"); await settle();
        expect(wired.layout().root).toBe("Library");
        expect(fake.files.get("Library/Hoard.base")).toContain('file.inFolder("Library")');
        expect(rescan).toHaveBeenCalledTimes(1);
    });

    it("does not rescan when a rename leaves the root unchanged", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard"), "Other/x.base": "views: []\n" });
        const rescan = vi.fn(); wired.onRootChanged(rescan);
        fake.externalRename("Other/x.base", "Other/y.base"); await settle();
        expect(rescan).not.toHaveBeenCalled();
        expect(wired.layout().root).toBe("Hoard");
    });

    it("runs at most once more for a burst of events", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard"), "Other/x.base": "views: []\n" });
        const load = vi.spyOn(wired.store, "load");
        fake.externalRename("Other/x.base", "Other/a.base");
        fake.externalRename("Other/a.base", "Other/b.base");
        fake.externalRename("Other/b.base", "Other/c.base");
        await settle();
        expect(load).toHaveBeenCalledTimes(2);
    });

    it("keeps settings writable after the move", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard") });
        fake.externalRename("Hoard/Hoard.base", "Library/Hoard.base"); await settle();
        await wired.settings.update((s) => { s.halfStarRatings = false; });
        expect(fake.files.get("Library/Hoard.base")).toContain("halfStarRatings: false");
        expect(fake.files.has("Hoard/Hoard.base")).toBe(false);
    });

    it("falls back to deferred when the base is deleted; the next change creates it at the old root", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard") });
        fake.externalDelete("Hoard/Hoard.base"); await settle();
        // the file wins: without a base the defaults apply
        expect(wired.settings.get().halfStarRatings).toBe(false);
        await wired.settings.update((s) => { s.halfStarRatings = true; });
        expect(fake.files.get("Hoard/Hoard.base")).toContain("halfStarRatings: true");
    });

    it("adopts a base that syncs in as delete + create at a new place", async () => {
        const { fake, wired } = await start({ "Hoard/Hoard.base": base("Hoard") });
        const rescan = vi.fn(); wired.onRootChanged(rescan);
        fake.externalDelete("Hoard/Hoard.base");
        fake.externalWrite("Media/Hoard.base", base("Media"));
        await settle();
        expect(wired.layout().root).toBe("Media");
        expect(rescan).toHaveBeenCalledTimes(1);
    });
});

describe("lazySourcesActions", () => {
    const refreshAll = vi.fn();
    const setSecret = vi.fn(() => Promise.resolve());
    const closed = vi.fn();
    const wired = (): SourcesActions => ({ secret: () => ({ name: "mine", custom: true, found: true }), setSecret, closed, test: () => Promise.resolve({ ok: true }), refreshAll });

    it("answers safely before the sources are wired", async () => {
        const actions = lazySourcesActions(() => undefined);
        expect(actions.secret("tmdbKey")).toEqual({ name: "hoard-tmdb-key", custom: false, found: false });
        await actions.setSecret("tmdbKey", "x");
        expect(() => actions.closed()).not.toThrow();
        expect(setSecret).not.toHaveBeenCalled();
        expect(await actions.test("tmdb")).toEqual({ ok: false, text: "Failed" });
        expect(() => actions.refreshAll()).not.toThrow();
    });

    it("hands every call to the wired actions once they exist", async () => {
        let current: SourcesActions | undefined;
        const actions = lazySourcesActions(() => current);
        current = wired();
        expect(actions.secret("tmdbKey")).toEqual({ name: "mine", custom: true, found: true });
        await actions.setSecret("tmdbKey", "x");
        expect(setSecret).toHaveBeenCalledWith("tmdbKey", "x");
        actions.closed();
        expect(closed).toHaveBeenCalledTimes(1);
        expect(await actions.test("omdb")).toEqual({ ok: true });
        actions.refreshAll();
        expect(refreshAll).toHaveBeenCalledTimes(1);
    });
});

describe("lazyMaintenanceActions", () => {
    it("does nothing before the watchlist is wired and hands over once it is", () => {
        const fetchMissingTotals = vi.fn();
        let current: { fetchMissingTotals: () => void } | undefined;
        const actions = lazyMaintenanceActions(() => current);
        expect(() => actions.fetchMissingTotals()).not.toThrow();
        current = { fetchMissingTotals };
        actions.fetchMissingTotals();
        expect(fetchMissingTotals).toHaveBeenCalledTimes(1);
    });
});

describe("lazyRootActions", () => {
    it("shows the layout's root and moves nothing until wired, then uses the wiring", async () => {
        const lazy = lazyRootActions(() => undefined, () => new VaultLayout("Media"));
        expect(lazy.root()).toBe("Media");
        await expect(lazy.move("X")).resolves.toBeUndefined();
        const move = vi.fn(() => Promise.resolve());
        const wired = lazyRootActions(() => ({ root: () => "Lib", move }), () => new VaultLayout("Media"));
        expect(wired.root()).toBe("Lib");
        await wired.move("X");
        expect(move).toHaveBeenCalledWith("X");
    });
});

describe("lazyAgentActions", () => {
    it("reads missing and does nothing before the install is wired, then hands over", async () => {
        const installSkills = vi.fn(() => Promise.resolve());
        let current: Parameters<typeof lazyAgentActions>[0] extends () => infer R ? R : never;
        const actions = lazyAgentActions(() => current);
        await actions.installSkills();
        expect(await actions.skillsStatus()).toBe("missing");
        current = { installSkills, skillsStatus: () => Promise.resolve("outdated") };
        await actions.installSkills();
        expect(installSkills).toHaveBeenCalledTimes(1);
        expect(await actions.skillsStatus()).toBe("outdated");
    });
});

describe("agentActions", () => {
    it("maps install and status of the skill install", async () => {
        const install = vi.fn(() => Promise.resolve());
        const actions = agentActions({ install, status: () => Promise.resolve("current") });
        await actions.installSkills();
        expect(install).toHaveBeenCalledTimes(1);
        expect(await actions.skillsStatus()).toBe("current");
    });
});

describe("registerSettingsTab", () => {
    async function withTab(files: Record<string, string> = {}) {
        const started = await start(files);
        const plugin = Object.assign(new Plugin(), { app: started.fake.app });
        const sources = { secret: () => ({ name: "hoard-tmdb-key", custom: false, found: false }), setSecret: () => Promise.resolve(), closed: () => undefined, test: () => Promise.resolve({ ok: true as const }), refreshAll: () => undefined };
        registerSettingsTab(plugin as unknown as ObsidianPlugin, started.wired, sources, { fetchMissingTotals: () => undefined }, { installSkills: () => Promise.resolve(), skillsStatus: () => Promise.resolve("missing") }, { root: () => "Hoard", move: () => Promise.resolve() });
        const tab = plugin.settingTabs[0];
        if (!(tab instanceof HoardSettingsTab)) throw new Error("no settings tab registered");
        return { ...started, tab };
    }

    afterEach(() => {
        Notice.shown.length = 0;
    });

    it("writes a flipped switch into the hoard block only (R2)", async () => {
        const base = 'filters:\n  and:\n    - file.inFolder("Hoard")\nhoard:\n  version: 1\nviews:\n  - type: table\n    name: All\n';
        const { fake, tab } = await withTab({ "Hoard/Hoard.base": base });
        tab.getSettingDefinitions();
        await tab.setControlValue("autoCompleteOnLastEpisode", false);
        expect(fake.files.get("Hoard/Hoard.base")).toBe(base.replace("  version: 1\n", "  version: 1\n  autoCompleteOnLastEpisode: false\n"));
    });

    it("creates no file and no folder by rendering the tab definitions (settings R3)", async () => {
        const { fake, tab, paths } = await withTab();
        tab.getSettingDefinitions();
        expect(paths()).toEqual([]);
        expect(fake.app.vault.getAbstractFileByPath("Hoard")).toBeNull();
    });

    it("hides a failed base creation from the user and creates it on the next change", async () => {
        const { fake, tab, paths } = await withTab();
        tab.getSettingDefinitions();
        const create = vi.spyOn(fake.app.vault, "create").mockRejectedValueOnce(new Error("disk full"));
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        await tab.setControlValue("halfStarRatings", true);
        expect(error).toHaveBeenCalled();
        expect(Notice.shown).toEqual([]);
        expect(paths()).toEqual([]);
        await tab.setControlValue("coloredTypeBadges", false);
        expect(create).toHaveBeenCalledTimes(2);
        const src = fake.files.get("Hoard/Hoard.base") ?? "";
        expect(src).toContain("halfStarRatings: true");
        expect(src).toContain("coloredTypeBadges: false");
    });
});
