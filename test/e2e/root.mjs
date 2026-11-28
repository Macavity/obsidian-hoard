// One Obsidian for all specs of a variant (`pnpm smoke:native`): this file is loaded with the specs and puts every spec
// file on the state a fresh instance would give it. It also stands in for mocha's `bail`, which would end the whole
// variant here: after a failure only the rest of that spec file is skipped.
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { browser } from "@wdio/globals";
import { afterEach, beforeEach } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { loaded, until, vaultPath } from "./support.mjs";
import { closeModals } from "./ui.mjs";

/** The seed the launcher staged; the plugin has written over the copy in the vault. */
const SEED = join("node_modules", ".cache", "hoard-wdio", "plugin", "data.json");

/** What a restart on a new vault copy would give: no dialog, no view, the fixture notes, the seeded plugin data. */
async function resetInstance() {
    await browser.executeObsidian(({ app }) => app.setting.close());
    await closeModals();
    await browser.execute(() => window.document.querySelectorAll(".notice, .menu, .suggestion-container").forEach((el) => el.remove()));
    await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType("hoard-view"));
    // off while its notes and data change underneath, so it reads both anew
    await obsidianPage.disablePlugin("hoard");
    await obsidianPage.resetVault();
    copyFileSync(SEED, join(vaultPath(), ".obsidian", "plugins", "hoard", "data.json"));
    await obsidianPage.enablePlugin("hoard");
    await until("plugin loaded after the reset", loaded, 30000);
}

let current = null;
const failed = new Set();

beforeEach(async function () {
    const file = this.currentTest.file;
    if (file !== current) {
        if (current !== null) await resetInstance();
        current = file;
    }
    // the tests of a spec build on each other: after the first failure the rest would only fail for want of its state
    if (failed.has(file)) this.skip();
});

afterEach(function () {
    if (this.currentTest.state === "failed") failed.add(this.currentTest.file);
});
