import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSkillInstall } from "./createSkillInstall";

afterEach(() => document.body.empty());

describe("createSkillInstall", () => {
    it("asks in the dialog, writes through the vault adapter and reports", async () => {
        const files = new Map<string, string>();
        const adapter = {
            exists: (p: string) => Promise.resolve(files.has(p)),
            mkdir: () => Promise.resolve(),
            read: (p: string) => Promise.resolve(files.get(p) ?? ""),
            write: (p: string, d: string) => Promise.resolve(void files.set(p, d)),
        };
        const saved = new Map<string, unknown>();
        const store = { get: () => undefined, set: (k: string, v: unknown) => Promise.resolve(void saved.set(k, v)) };
        const onInstalled = vi.fn();
        const install = createSkillInstall({ app: { vault: { adapter } } as unknown as App, store, version: "1.2.3", onInstalled });
        const run = install.install();
        const confirm = Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === "Install");
        confirm?.click();
        await run;
        expect(files.get(".agents/skills/hoard-migrate/SKILL.md")).toContain('version: "1.2.3"');
        expect(saved.get("agentSkillTargets")).toEqual([".agents/skills"]);
        expect(onInstalled).toHaveBeenCalledWith([{ target: ".agents/skills", ok: true }]);
    });
});
