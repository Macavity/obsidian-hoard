// Step "agentSkills": the settings group "Agents" installs the bundled skill. The button opens a dialog with `.agents/skills`
// ticked, `.claude/skills` not and an empty folder field; Install writes <folder>/hoard-migrate/SKILL.md and references/
// into the vault, stamped with the plugin version, and the row then reads "up to date" and no longer offers an update.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { markSourceRow, openSettings } from "../entries.mjs";
import { shot, until, vaultPath } from "../support.mjs";
import { click, count, texts, waitForSelector } from "../ui.mjs";

const STEP = "agentSkills";
const ROW_NAMES = ["Agent skills", "Agent-Skills"];
const ROW = "[data-hoard-smoke='row-agents']";
const BUTTON = `${ROW} button`;
// by its own content, not by position: a notice container may follow the dialog in the body
const DIALOG = ".modal-container:has(input[data-folder])";
const NOT_INSTALLED = ["Not installed.", "Nicht installiert."];
const UP_TO_DATE = ["Installed and up to date.", "Installiert und aktuell."];
const UPDATE_LABELS = ["Update Hoard agent skills", "Hoard Agent Skills aktualisieren"];
const MANIFEST = resolve(dirname(fileURLToPath(import.meta.url)), "../../../manifest.json");

const skillDir = () => join(vaultPath(), ".agents", "skills", "hoard-migrate");
const rowText = () => browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", `${ROW} .setting-item-description`);
const buttonText = () => browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", BUTTON);
const checked = (folder) => browser.execute((sel) => String(window.document.querySelector(sel)?.checked), `${DIALOG} input[data-folder='${folder}']`);

/** The version the manifest carries: the one the installed skill must be stamped with. */
const manifestVersion = () => JSON.parse(readFileSync(MANIFEST, "utf8")).version;

describe(STEP, () => {
    it("the row says not installed and offers no update", async () => {
        await openSettings();
        await until("agents row", () => markSourceRow(ROW_NAMES, "row-agents"));
        await browser.execute((sel) => window.document.querySelector(sel).scrollIntoView({ block: "start" }), ROW);
        await until("row says not installed", async () => {
            const text = await rowText();
            return NOT_INSTALLED.some((s) => text.includes(s));
        });
        expect(UPDATE_LABELS).not.toContain((await buttonText()).trim());
        await shot(STEP, "row");
    });

    it("the dialog ticks .agents/skills by default", async () => {
        await click(BUTTON);
        await waitForSelector(`${DIALOG} input[data-folder]`);
        expect(await checked(".agents/skills")).toBe("true");
        expect(await checked(".claude/skills")).toBe("false");
        const field = await browser.execute((sel) => window.document.querySelector(sel)?.value ?? "missing", `${DIALOG} input[type='text']`);
        expect(field).toBe("");
        await shot(STEP, "dialog");
    });

    it("Install writes the skill into the vault and the row reads up to date", async () => {
        await browser.execute((sel) => window.document.querySelector(sel).setAttribute("data-hoard-smoke", "install"), `${DIALOG} button.mod-cta`);
        await click("[data-hoard-smoke='install']");
        await until("SKILL.md written", () => existsSync(join(skillDir(), "SKILL.md")), 15000);
        await until("install dialog closed", async () => (await count(`${DIALOG} input[data-folder]`)) === 0);
        await until(
            async () => `row says up to date (${await rowText()})`,
            async () => {
                const text = await rowText();
                return UP_TO_DATE.some((s) => text.includes(s));
            },
            15000,
        );

        const skill = join(skillDir(), "SKILL.md");
        expect(existsSync(skill)).toBe(true);
        const text = readFileSync(skill, "utf8");
        const version = /^\s+version:\s*"?([^"\n]*)"?\s*$/m.exec(text)?.[1];
        expect(version).toBe(manifestVersion());
        expect(text).not.toContain("{{");
        const refs = join(skillDir(), "references");
        expect(existsSync(refs)).toBe(true);
        expect(readdirSync(refs)).toEqual(expect.arrayContaining(["known-sources.md", "note-format.md", "pitfalls.md"]));
        expect(existsSync(join(vaultPath(), ".claude", "skills", "hoard-migrate"))).toBe(false);

        expect(UPDATE_LABELS).not.toContain((await buttonText()).trim());
        const row = (await texts(ROW)).join(" ");
        expect(row).not.toContain("update is available");
        expect(row).not.toContain("Update ist verfügbar");
        await shot(STEP, "installed");
    });
});
