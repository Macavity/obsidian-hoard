import type { App } from "obsidian";
import { afterEach, describe, expect, it } from "vitest";
import { chooseTargets } from "./InstallSkillsModal";

const app = {} as App;
const modal = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".modal");
    if (!el) throw new Error("no modal");
    return el;
};
const box = (folder: string): HTMLInputElement => {
    const el = modal().querySelector<HTMLInputElement>(`input[type=checkbox][data-folder="${folder}"]`);
    if (!el) throw new Error(`no checkbox ${folder}`);
    return el;
};
const field = (): HTMLInputElement => modal().querySelector<HTMLInputElement>("input[type=text]") as HTMLInputElement;
const button = (text: string): HTMLButtonElement => Array.from(modal().querySelectorAll("button")).find((b) => b.textContent === text) as HTMLButtonElement;
const type = (value: string): void => {
    field().value = value;
    field().dispatchEvent(new Event("input"));
};
const toggle = (el: HTMLInputElement): void => {
    el.checked = !el.checked;
    el.dispatchEvent(new Event("change"));
};

afterEach(() => document.body.empty());

describe("chooseTargets", () => {
    it("preselects .agents/skills and offers .claude/skills and a folder of your own", () => {
        void chooseTargets(app, []);
        expect(box(".agents/skills").checked).toBe(true);
        expect(box(".claude/skills").checked).toBe(false);
        expect(field().value).toBe("");
        expect(button("Install").disabled).toBe(false);
        expect(modal().textContent).toContain("<folder>/hoard-migrate/");
    });

    it("preselects what was stored, a folder of your own in the text field", () => {
        void chooseTargets(app, [".claude/skills", ".codex/skills"]);
        expect(box(".agents/skills").checked).toBe(false);
        expect(box(".claude/skills").checked).toBe(true);
        expect(field().value).toBe(".codex/skills");
    });

    it("disables confirm without a target", () => {
        void chooseTargets(app, []);
        toggle(box(".agents/skills"));
        expect(button("Install").disabled).toBe(true);
        type("notes/skills");
        expect(button("Install").disabled).toBe(false);
    });

    it.each([
        ["../x", "The folder must be inside the vault."],
        ["/etc", "The folder must be relative to the vault."],
    ])("shows why %s is refused and disables confirm", (text, reason) => {
        void chooseTargets(app, []);
        type(text);
        expect(modal().textContent).toContain(reason);
        expect(button("Install").disabled).toBe(true);
        type("");
        expect(modal().textContent).not.toContain(reason);
        expect(button("Install").disabled).toBe(false);
    });

    it("returns the resolved targets without duplicates", async () => {
        const result = chooseTargets(app, []);
        toggle(box(".claude/skills"));
        type(" ./.claude//skills/ ");
        button("Install").click();
        expect(await result).toEqual([".agents/skills", ".claude/skills"]);
    });

    it("returns null on Cancel", async () => {
        const cancelled = chooseTargets(app, []);
        button("Cancel").click();
        expect(await cancelled).toBeNull();
    });
});
