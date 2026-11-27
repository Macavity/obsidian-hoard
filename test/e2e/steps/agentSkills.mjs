// Step "agentSkills": the settings group "Agents" installs the bundled skill. The button opens a dialog with `.agents/skills`
// ticked, `.claude/skills` not and an empty folder field; Install writes <folder>/hoard-migrate/SKILL.md and references/
// into the vault, stamped with the plugin version, and the row then reads "up to date" and no longer offers an update.
// The step removes `.agents/` before and after, also when it fails. The remembered target lives in the plugin's data.json,
// which `vault:reset` rewrites from the seed at the end of the smoke.
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, REPO, VAULT_PATH } from "../../../scripts/lib/cli.mjs";
import { count, markSourceRow, openSettings, texts, until } from "../entries.mjs";
import { click, closeModals, renderFrame, waitForSelector } from "../ui.mjs";

const ROW_NAMES = ["Agent skills", "Agent-Skills"];
const ROW = "[data-hoard-smoke='row-agents']";
const BUTTON = `${ROW} button`;
// by its own content, not by position: a notice container may follow the dialog in the body
const DIALOG = ".modal-container:has(input[data-folder])";
const NOT_INSTALLED = ["Not installed.", "Nicht installiert."];
const UP_TO_DATE = ["Installed and up to date.", "Installiert und aktuell."];
const UPDATE_LABELS = ["Update Hoard Agent Skills", "Hoard Agent Skills aktualisieren"];
const AGENTS_DIR = join(VAULT_PATH, ".agents");
const SKILL_DIR = join(AGENTS_DIR, "skills", "hoard-migrate");

const rowText = () => evalJs(`document.querySelector(${JSON.stringify(`${ROW} .setting-item-description`)})?.textContent ?? ''`);
const buttonText = () => evalJs(`document.querySelector(${JSON.stringify(BUTTON)})?.textContent ?? ''`);
const checked = (folder) => evalJs(`String(document.querySelector(${JSON.stringify(`${DIALOG} input[data-folder='${folder}']`)})?.checked)`);

/** The version the manifest carries: the one the installed skill must be stamped with. */
const manifestVersion = () => JSON.parse(readFileSync(join(REPO, "manifest.json"), "utf8")).version;

function checkDialog() {
    assert(checked(".agents/skills") === "true", ".agents/skills is ticked by default");
    assert(checked(".claude/skills") === "false", ".claude/skills is not ticked by default");
    const field = evalJs(`document.querySelector(${JSON.stringify(`${DIALOG} input[type='text']`)})?.value ?? 'missing'`);
    assert(field === "", `the folder field is empty (${field})`);
}

function checkFiles() {
    const skill = join(SKILL_DIR, "SKILL.md");
    assert(existsSync(skill), `${skill} exists`);
    const text = readFileSync(skill, "utf8");
    const version = /^\s+version:\s*"?([^"\n]*)"?\s*$/m.exec(text)?.[1];
    assert(version === manifestVersion(), `SKILL.md carries the manifest version ${manifestVersion()} (found ${version})`);
    assert(!text.includes("{{"), "SKILL.md has no unreplaced placeholder");
    const refs = join(SKILL_DIR, "references");
    const expected = ["known-sources.md", "note-format.md", "pitfalls.md"];
    assert(existsSync(refs) && expected.every((f) => readdirSync(refs).includes(f)), `references/ holds ${expected.join(", ")}`);
    assert(!existsSync(join(VAULT_PATH, ".claude", "skills", "hoard-migrate")), ".claude/skills was not written");
}

async function run(ctx) {
    rmSync(AGENTS_DIR, { recursive: true, force: true });
    try {
        await openSettings();
        await until("agents row", () => markSourceRow(ROW_NAMES, "row-agents"));
        evalJs(`(document.querySelector(${JSON.stringify(ROW)}).scrollIntoView({ block: 'start' }), 'ok')`);
        await until(`row says not installed (${rowText()})`, () => NOT_INSTALLED.some((s) => rowText().includes(s)));
        assert(!UPDATE_LABELS.includes(buttonText().trim()), "the button does not offer an update before an install");
        ctx.shot("row");

        await click(BUTTON);
        await waitForSelector(`${DIALOG} input[data-folder]`);
        checkDialog();
        ctx.shot("dialog");

        evalJs(`(document.querySelector(${JSON.stringify(`${DIALOG} button.mod-cta`)}).setAttribute('data-hoard-smoke', 'install'), 'ok')`);
        await click("[data-hoard-smoke='install']");
        await until("SKILL.md written", () => existsSync(join(SKILL_DIR, "SKILL.md")), 15000);
        await until("install dialog closed", () => {
            renderFrame();
            return count(`${DIALOG} input[data-folder]`) === 0;
        });
        await until(`row says up to date (${rowText()})`, () => UP_TO_DATE.some((s) => rowText().includes(s)), 15000);
        checkFiles();
        assert(!UPDATE_LABELS.includes(buttonText().trim()), `the button offers no update after the install (${buttonText()})`);
        assert(!texts(ROW).join(" ").includes("update is available") && !texts(ROW).join(" ").includes("Update ist verfügbar"), "the row reports no update");
        ctx.shot("installed");
    } finally {
        await closeModals();
        rmSync(AGENTS_DIR, { recursive: true, force: true });
    }
}

export const agentSkillsStep = { name: "agentSkills", run };
