import { beforeEach, describe, expect, it, vi } from "vitest";
import { TARGETS_KEY } from "../domain/targets";
import { bundledSkills } from "./bundledSkills";
import { SkillInstaller, type TargetOutcome } from "./SkillInstaller";
import { skillInstallAction } from "./skillInstallAction";

const dialog = vi.fn<(preselected: readonly string[]) => Promise<readonly string[] | null>>();

const VERSION = "1.2.3";

/** An in-memory adapter; `gate` lets a test hold every write. */
function fakeAdapter(opts: { failOn?: string; gate?: () => Promise<void> } = {}) {
    const files = new Map<string, string>();
    const folders = new Set<string>();
    return {
        files,
        exists: (p: string) => Promise.resolve(files.has(p) || folders.has(p)),
        mkdir: (p: string) => Promise.resolve(void folders.add(p)),
        read: (p: string) => Promise.resolve(files.get(p) ?? ""),
        write: async (p: string, d: string) => {
            await opts.gate?.();
            if (opts.failOn && p.startsWith(opts.failOn)) throw new Error("EACCES");
            files.set(p, d);
        },
    };
}

function fakeStore(initial: Record<string, unknown> = {}) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        get: <T>(key: string, read: (v: unknown) => T | undefined) => (data.has(key) ? read(data.get(key)) : undefined),
        set: vi.fn((key: string, value: unknown) => Promise.resolve(void data.set(key, value))),
    };
}

function setup(adapter = fakeAdapter(), stored: Record<string, unknown> = {}) {
    const store = fakeStore(stored);
    const onInstalled = vi.fn<(outcomes: readonly TargetOutcome[]) => void>();
    const action = skillInstallAction(new SkillInstaller(adapter, bundledSkills(VERSION), VERSION), store, dialog, onInstalled);
    return { action, store, onInstalled, adapter };
}

const skillFile = (target: string): string => `${target}/hoard-migrate/SKILL.md`;

beforeEach(() => dialog.mockReset());

describe("skillInstallAction", () => {
    it("writes and saves nothing when the dialog is closed", async () => {
        dialog.mockResolvedValue(null);
        const { action, store, onInstalled, adapter } = setup();
        await action.install();
        expect(adapter.files.size).toBe(0);
        expect(store.set).not.toHaveBeenCalled();
        expect(onInstalled).not.toHaveBeenCalled();
    });

    it("preselects the stored targets", async () => {
        dialog.mockResolvedValue(null);
        await setup(fakeAdapter(), { [TARGETS_KEY]: [".claude/skills"] }).action.install();
        expect(dialog.mock.calls[0]?.[0]).toEqual([".claude/skills"]);
    });

    it("preselects nothing when nothing was stored", async () => {
        dialog.mockResolvedValue(null);
        await setup().action.install();
        expect(dialog.mock.calls[0]?.[0]).toEqual([]);
    });

    it("installs into the chosen targets, saves them and reports the outcomes", async () => {
        dialog.mockResolvedValue([".agents/skills", "own/skills"]);
        const { action, store, onInstalled, adapter } = setup();
        await action.install();
        expect(adapter.files.get(skillFile(".agents/skills"))).toContain(`version: "${VERSION}"`);
        expect(adapter.files.has(skillFile("own/skills"))).toBe(true);
        expect(store.data.get(TARGETS_KEY)).toEqual([".agents/skills", "own/skills"]);
        expect(onInstalled).toHaveBeenCalledWith([
            { target: ".agents/skills", ok: true },
            { target: "own/skills", ok: true },
        ]);
    });

    it("remembers the targets that were written as the new selection", async () => {
        dialog.mockResolvedValue([".claude/skills", "bad/skills"]);
        const { action, store, onInstalled } = setup(fakeAdapter({ failOn: "bad/skills" }), { [TARGETS_KEY]: [".agents/skills", ".claude/skills"] });
        await action.install();
        expect(store.data.get(TARGETS_KEY)).toEqual([".claude/skills"]);
        expect(onInstalled).toHaveBeenCalledWith([
            { target: ".claude/skills", ok: true },
            { target: "bad/skills", ok: false, error: "EACCES" },
        ]);
    });

    it("saves nothing when every target failed", async () => {
        dialog.mockResolvedValue(["bad/skills"]);
        const { action, store, onInstalled } = setup(fakeAdapter({ failOn: "bad/skills" }));
        await action.install();
        expect(store.set).not.toHaveBeenCalled();
        expect(onInstalled).toHaveBeenCalledTimes(1);
    });

    it("starts one run for two calls", async () => {
        let close: (v: string[] | null) => void = () => undefined;
        dialog.mockReturnValue(new Promise((resolve) => (close = resolve)));
        const { action } = setup();
        const first = action.install();
        await action.install();
        expect(dialog).toHaveBeenCalledTimes(1);
        close(null);
        await first;
        dialog.mockResolvedValue(null);
        await action.install();
        expect(dialog).toHaveBeenCalledTimes(2);
    });

    it("starts nothing after stop", async () => {
        const { action } = setup();
        action.stop();
        await action.install();
        expect(dialog).not.toHaveBeenCalled();
    });

    it("writes nothing when stopped while the dialog was open", async () => {
        let close: (v: string[] | null) => void = () => undefined;
        dialog.mockReturnValue(new Promise((resolve) => (close = resolve)));
        const { action, adapter, onInstalled } = setup();
        const run = action.install();
        action.stop();
        close([".agents/skills"]);
        await run;
        expect(adapter.files.size).toBe(0);
        expect(onInstalled).not.toHaveBeenCalled();
    });

    it("stops after the file in flight and reports no notice", async () => {
        let release: () => void = () => undefined;
        let writes = 0;
        const adapter = fakeAdapter({ gate: () => (++writes === 1 ? new Promise<void>((r) => (release = r)) : Promise.resolve()) });
        dialog.mockResolvedValue([".agents/skills"]);
        const { action, onInstalled, store } = setup(adapter);
        const run = action.install();
        await vi.waitFor(() => expect(writes).toBe(1));
        action.stop();
        release();
        await run;
        expect(adapter.files.size).toBe(1);
        expect(onInstalled).not.toHaveBeenCalled();
        expect(store.set).not.toHaveBeenCalled();
    });

    it("logs a failing run and allows the next", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        dialog.mockRejectedValueOnce(new Error("boom"));
        const { action } = setup();
        await action.install();
        expect(error).toHaveBeenCalled();
        dialog.mockResolvedValue(null);
        await action.install();
        expect(dialog).toHaveBeenCalledTimes(2);
    });
});

describe("status", () => {
    it("is missing when no target is stored", async () => {
        expect(await setup().action.status()).toBe("missing");
        expect(await setup(fakeAdapter(), { [TARGETS_KEY]: [] }).action.status()).toBe("missing");
    });

    it("follows the installed files of the stored targets", async () => {
        dialog.mockResolvedValue([".agents/skills"]);
        const { action, adapter } = setup();
        await action.install();
        expect(await action.status()).toBe("current");
        adapter.files.set(skillFile(".agents/skills"), '---\nname: hoard-migrate\nmetadata:\n  version: "0.0.1"\n---\n');
        expect(await action.status()).toBe("outdated");
    });
});
