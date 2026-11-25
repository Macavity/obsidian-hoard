// Step "settingsToggle": a switch in the settings tab writes its value into the hoard block of Hoard.base, and only
// that line of the file changes. The switch is flipped back at the end, so the file is byte-identical again.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, VAULT_PATH, waitFor } from "../../../scripts/lib/cli.mjs";
import { click, waitForSelector } from "../ui.mjs";

const BASE = join(VAULT_PATH, "Hoard", "Hoard.base");
const KEY = "halfStarRatings";
const ROW = "[data-hoard-smoke='settings-toggle']";
const SWITCH = `${ROW} .checkbox-container`;
/** The row name in English and German. */
const NAMES = ["Half-star ratings", "Halbe Sterne"];

const readBase = () => readFileSync(BASE, "utf8");

/** Marks the settings row whose name is the half-star switch, so a selector can reach it. */
function markRow() {
    return evalJs(`(() => {
    const names = [...document.querySelectorAll('.setting-item-name')];
    const name = names.find((el) => ${JSON.stringify(NAMES)}.includes(el.textContent.trim()));
    const row = name?.closest('.setting-item');
    if (!row) return 'false';
    row.setAttribute('data-hoard-smoke', 'settings-toggle');
    return 'true';
})()`) === "true";
}

/**
 * Desktop Obsidian opens the settings in their own window by default (`settingsPopoutWindow`), where neither `eval` nor
 * the CDP input of ui.mjs reach; the test vault's app.json turns that off.
 */
async function openTab() {
    assert(evalJs("String(app.setting.shouldUsePopout())") !== "true", "settings open in the main window (settingsPopoutWindow: false in app.json)");
    evalJs("(app.setting.open(), app.setting.openTabById('hoard'), 'ok')");
    await waitFor(markRow, 10000, 250);
    await waitForSelector(SWITCH);
}

/** Flips the switch and waits until the base on disk holds `value`. */
async function flip(value) {
    await click(SWITCH);
    await waitFor(() => readBase().includes(`  ${KEY}: ${value}\n`), 10000, 250);
}

async function run(ctx) {
    const before = readBase();
    assert(before.includes(`  ${KEY}: false\n`), `${KEY} starts off in Hoard.base`);
    await openTab();
    ctx.shot("tab");

    await flip(true);
    const expected = before.replace(`  ${KEY}: false\n`, `  ${KEY}: true\n`);
    if (readBase() !== expected) ctx.fail("Hoard.base changed outside the half-star line");
    ctx.shot("flipped");

    await flip(false);
    if (readBase() !== before) ctx.fail("Hoard.base is not byte-identical after flipping back");
}

export const settingsToggleStep = { name: "settingsToggle", run };
