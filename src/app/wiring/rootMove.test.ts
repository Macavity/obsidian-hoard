import { afterEach, describe, expect, it, vi } from "vitest";
import { parse, stringify } from "yaml";
import type { App, TAbstractFile } from "obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { startSettings } from "./settings";
import { Notice } from "../../../test/__mocks__/obsidian";
import { RootMover, rootActions } from "./rootMove";
import { VaultLayout } from "../../shared/storage/VaultLayout";

const base = (root: string): string => `filters:\n  and:\n    - file.inFolder("${root}")\nhoard:\n  version: 1\n`;
const note = "---\nName: A\n---\n";

async function setup(files: Record<string, string>) {
    const fake = createFakeApp(files);
    const wired = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const flush = vi.fn(() => Promise.resolve());
    const mover = (fileManager: Pick<typeof fake.app.fileManager, "renameFile"> = fake.app.fileManager): RootMover =>
        new RootMover(fake.app.vault, fileManager, wired.layout, flush, wired.createBaseAt, wired.relocate);
    return { fake, wired, mover, flush, paths: () => [...fake.files.keys()].sort() };
}

afterEach(() => {
    vi.restoreAllMocks();
    document.body.querySelectorAll(".modal").forEach((m) => m.remove());
    Notice.shown.length = 0;
});

const modal = (): HTMLElement | null => document.body.querySelector<HTMLElement>(".modal");
const press = (text: string): void => {
    const btn = Array.from(modal()?.querySelectorAll("button") ?? []).find((b) => b.textContent === text);
    if (!btn) throw new Error(`no button ${text}`);
    btn.click();
};

describe("RootMover", () => {
    it("moves the type folders and the base, base last, and the root follows", async () => {
        const { fake, wired, mover, flush } = await setup({
            "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "Hoard/Comics/C.md": note, "Hoard/own.md": "x",
        });
        const order: string[] = [];
        fake.app.vault.on("rename", (f: TAbstractFile) => order.push(f.path));
        const rescan = vi.fn();
        wired.onRootChanged(rescan);
        expect(await mover().move("Referenzen/Media")).toEqual({ ok: true, root: "Referenzen/Media" });
        expect(flush).toHaveBeenCalledTimes(1);
        expect(order.at(-1)).toBe("Referenzen/Media/Hoard.base");
        expect(fake.files.has("Referenzen/Media/Movie/A.md")).toBe(true);
        expect(fake.files.has("Referenzen/Media/Comics/C.md")).toBe(true);
        expect(fake.files.has("Hoard/own.md")).toBe(true);
        expect(fake.files.get("Referenzen/Media/Hoard.base")).toContain('file.inFolder("Referenzen/Media")');
        expect(wired.layout().root).toBe("Referenzen/Media");
        expect(rescan).toHaveBeenCalledTimes(1);
    });

    it("moves to the vault root and back", async () => {
        const { fake, wired, mover } = await setup({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Series/S.md": note });
        expect(await mover().move("/")).toEqual({ ok: true, root: "" });
        expect(fake.files.has("Series/S.md")).toBe(true);
        expect(fake.files.has("Hoard.base")).toBe(true);
        expect(await mover().move("Library")).toEqual({ ok: true, root: "Library" });
        expect(fake.files.has("Library/Series/S.md")).toBe(true);
        expect(wired.layout().root).toBe("Library");
    });

    it.each([
        ["../out", "invalid"],
        ["..\\out", "invalid"],
        ["a\\..\\..\\x", "invalid"],
        [".obsidian", "invalid"],
        [".obsidian/x", "invalid"],
        ["Media/.hidden", "invalid"],
        ["hoard", "case-only"],
        ["library", "target-occupied"],
        ["A\u0007B", "invalid"],
        ["Hoard", "same"],
        ["Hoard/", "same"],
        ["file.md", "target-is-file"],
        ["Hoard/Movie", "inside-type-folder"],
        ["Hoard/Movie/sub", "inside-type-folder"],
        ["Taken", "target-occupied"],
        ["HasBase", "target-occupied"],
    ])("refuses %j with %s and changes nothing", async (target, reason) => {
        const { mover, flush, paths } = await setup({
            "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "file.md": "x",
            "Taken/Series/S.md": note, "HasBase/Hoard.base": "views: []\n", "Library/Movie/L.md": note,
        });
        const before = paths();
        expect(await mover().move(target)).toEqual({ ok: false, reason, moved: [] });
        expect(paths()).toEqual(before);
        expect(flush).not.toHaveBeenCalled();
    });

    it("creates the base at the target on a fresh install, without traces at the old root", async () => {
        const { fake, wired, mover, paths } = await setup({});
        expect(await mover().move("Library")).toEqual({ ok: true, root: "Library" });
        expect(paths()).toEqual(["Library/Hoard.base"]);
        expect(fake.app.vault.getAbstractFileByPath("Hoard")).toBeNull();
        expect(wired.layout().root).toBe("Library");
    });

    it("takes empty type folders along on a fresh install", async () => {
        const { fake, mover } = await setup({});
        await fake.app.vault.createFolder("Hoard/Movie");
        expect(await mover().move("Library")).toEqual({ ok: true, root: "Library" });
        expect(fake.app.vault.getAbstractFileByPath("Library/Movie")).not.toBeNull();
        expect(fake.app.vault.getAbstractFileByPath("Hoard/Movie")).toBeNull();
    });

    it("reports a failure when another hoard base keeps the root elsewhere after the move", async () => {
        const { wired, mover } = await setup({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "Old/Hoard.base": base("Old") });
        // Old/ sorts after Hoard/ but before Zeta/: once the base leaves Hoard, Old wins
        expect(await mover().move("Zeta")).toEqual({ ok: false, reason: "other-base", moved: ["Hoard/Movie", "Hoard/Hoard.base"] });
        expect(wired.layout().root).toBe("Old");
    });

    it("moves nothing when no base can be created at the target", async () => {
        const { fake, wired, flush, paths } = await setup({ "Hoard/Movie/A.md": note });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const noBase = (): Promise<void> => Promise.reject(new Error("no base was created"));
        const mover = new RootMover(fake.app.vault, fake.app.fileManager, wired.layout, flush, noBase, wired.relocate);
        const before = paths();
        expect(await mover.move("Library")).toEqual({ ok: false, reason: "failed", moved: [] });
        expect(paths()).toEqual(before);
        expect(wired.layout().root).toBe("Hoard");
    });

    it("accepts the Hoard.base it creates when the renamed base is gone and not yet relocated (#33)", async () => {
        const { fake, wired, flush } = await setup({ "Hoard/Movie/A.md": note });
        // the layout still names the deleted Movies.base until the relocate runs
        let stale = true;
        const layout = (): VaultLayout => (stale ? new VaultLayout(wired.layout().root, "Movies.base") : wired.layout());
        const createBaseAt = async (root: string): Promise<void> => {
            stale = false;
            await wired.createBaseAt(root);
        };
        const mover = new RootMover(fake.app.vault, fake.app.fileManager, layout, flush, createBaseAt, wired.relocate);
        expect(await mover.move("Media")).toEqual({ ok: true, root: "Media" });
        expect(fake.files.has("Media/Hoard.base")).toBe(true);
        expect(fake.files.has("Media/Movie/A.md")).toBe(true);
    });

    it("moves a base with another name under its name (#33)", async () => {
        const { fake, wired, mover } = await setup({ "Hoard/Movies.base": base("Hoard"), "Hoard/Movie/A.md": note });
        expect(await mover().move("Media")).toEqual({ ok: true, root: "Media" });
        expect(fake.files.has("Media/Movies.base")).toBe(true);
        expect(fake.files.has("Media/Hoard.base")).toBe(false);
        expect(fake.files.has("Media/Movie/A.md")).toBe(true);
        expect(fake.files.get("Media/Movies.base")).toContain('file.inFolder("Media")');
        expect(wired.layout().basePath).toBe("Media/Movies.base");
    });

    it("refuses a target that holds a Hoard.base when the own base has another name (#33)", async () => {
        const { mover } = await setup({ "Hoard/Movies.base": base("Hoard"), "Media/Hoard.base": "x" });
        expect(mover().check("Media")).toBe("target-occupied");
    });

    it("stops at a failing rename, reports what moved, and keeps the root", async () => {
        const { fake, wired, mover } = await setup({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "Hoard/Comics/C.md": note });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const fm = fake.app.fileManager;
        const failing = { renameFile: (f: TAbstractFile, to: string) => (f.path === "Hoard/Comics" ? Promise.reject(new Error("io")) : fm.renameFile(f, to)) };
        expect(await mover(failing).move("Library")).toEqual({ ok: false, reason: "failed", moved: ["Hoard/Movie"] });
        expect(fake.files.has("Hoard/Hoard.base")).toBe(true);
        expect(wired.layout().root).toBe("Hoard");
    });
});

describe("rootActions", () => {
    async function actions(files: Record<string, string>) {
        const s = await setup(files);
        const act = rootActions({} as App, s.mover(), s.wired.layout, () => 2);
        return { ...s, act };
    }

    it("shows the current root", async () => {
        const { act } = await actions({ "Media/Hoard.base": base("Media") });
        expect(act.root()).toBe("Media");
    });

    it("asks with count, old and new place, and moves after a yes", async () => {
        const { act, fake } = await actions({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note });
        const done = act.move("/");
        expect(modal()?.textContent).toContain("Move 2 entries, the type folders and Hoard.base from Hoard to /?");
        press("Move");
        await done;
        expect(fake.files.has("Movie/A.md")).toBe(true);
        expect(Notice.shown.at(-1)).toBe("Hoard now lives in /.");
    });

    it("names the base by its own name when asking (#33)", async () => {
        const { act } = await actions({ "Hoard/Movies.base": base("Hoard"), "Hoard/Movie/A.md": note });
        void act.move("Media");
        expect(modal()?.textContent).toContain("Move 2 entries, the type folders and Movies.base from Hoard to Media?");
        press("Cancel");
    });

    it("moves nothing after a no", async () => {
        const { act, paths } = await actions({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note });
        const before = paths();
        const done = act.move("Library");
        press("Cancel");
        await done;
        expect(paths()).toEqual(before);
        expect(Notice.shown).toEqual([]);
    });

    it("reports a refused target without asking", async () => {
        const { act } = await actions({ "Hoard/Hoard.base": base("Hoard"), "Taken/Movie/B.md": note });
        await act.move("Taken");
        expect(modal()).toBeNull();
        expect(Notice.shown.at(-1)).toContain("already holds");
    });

    it("names the folders that moved when a move stops", async () => {
        const s = await setup({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "Hoard/Comics/C.md": note });
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const fm = s.fake.app.fileManager;
        const failing = { renameFile: (f: TAbstractFile, to: string) => (f.path === "Hoard/Comics" ? Promise.reject(new Error("io")) : fm.renameFile(f, to)) };
        const act = rootActions({} as App, s.mover(failing), s.wired.layout, () => 2);
        const done = act.move("Library");
        press("Move");
        await done;
        expect(Notice.shown.at(-1)).toBe("The move stopped; Hoard stays where it was. Already moved: Hoard/Movie.");
    });

    it("says so when another hoard base takes the root, without listing the moved folders", async () => {
        const s = await setup({ "Hoard/Hoard.base": base("Hoard"), "Hoard/Movie/A.md": note, "Old/Hoard.base": base("Old") });
        const act = rootActions({} as App, s.mover(), s.wired.layout, () => 1);
        const done = act.move("Zeta");
        press("Move");
        await done;
        expect(Notice.shown.at(-1)).toBe("The folders moved, but another Hoard base file now decides the root. Remove or rename the other one.");
    });
});
