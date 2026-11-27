// Port of test/e2e/steps/settingsToggle.mjs: a switch in the settings tab writes its value into the hoard block of
// Hoard.base, and only that line of the file changes. The switch is flipped back, so the file is byte-identical again.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { markSourceRow, openSettings } from "../entries.mjs";
import { assert, shot, until, vaultPath } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "settingsToggle";
const KEY = "halfStarRatings";
const ROW = "[data-hoard-smoke='settings-toggle']";
const SWITCH = `${ROW} .checkbox-container`;
/** The row name in English and German. */
const NAMES = ["Half-star ratings", "Halbe Sterne"];

const readBase = () => readFileSync(join(vaultPath(), "Hoard", "Hoard.base"), "utf8");

/** Flips the switch and waits until the base on disk holds `value`. */
async function flip(value) {
    await click(SWITCH);
    await until(`Hoard.base holds ${KEY}: ${value}`, () => readBase().includes(`  ${KEY}: ${value}\n`));
}

describe(STEP, () => {
    let before;

    it("opens the settings tab with the switch off", async () => {
        before = readBase();
        assert(before.includes(`  ${KEY}: false\n`), `${KEY} starts off in Hoard.base`);
        await openSettings();
        await until("half-star row", () => markSourceRow(NAMES, "settings-toggle"));
        await waitForSelector(SWITCH);
        await shot(STEP, "tab");
    });

    it("flipping it on changes only the half-star line", async () => {
        await flip(true);
        expect(readBase()).toBe(before.replace(`  ${KEY}: false\n`, `  ${KEY}: true\n`));
        await shot(STEP, "flipped");
    });

    it("flipping it back leaves the file byte-identical", async () => {
        await flip(false);
        expect(readBase()).toBe(before);
    });
});
