// Basics of the wdio specs: which variant runs, where its vault copy lies, screenshots, waiting and failing.
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";

/** Screenshots: test/e2e/screenshots in the checkout unless SMOKE_OUT says otherwise (the container sets /out). */
const OUT = resolve(process.env.SMOKE_OUT ?? fileURLToPath(new URL("screenshots", import.meta.url)));

/** "phone" under emulateMobile, else "desktop". */
export const variant = () => (browser.requestedCapabilities["wdio:obsidianOptions"]?.emulateMobile ? "phone" : "desktop");

/** Layout ready, hoard loaded and enabled. */
export const loaded = () => browser.executeObsidian(({ app }) => app.workspace.layoutReady && !!app.plugins.plugins["hoard"] && app.plugins.enabledPlugins.has("hoard"));

/** The class list of <body>, e.g. to look for `is-phone`. */
export const bodyClasses = async () => ((await browser.$("body").getAttribute("class")) ?? "").split(/\s+/);

/** The temporary copy of the fixture vault this Obsidian instance has open (one per spec file and variant). */
export const vaultPath = () => obsidianPage.getVaultPath();

/** Saves a screenshot as `<out>/<step>/<name>--<variant>.png` and returns its path. */
export async function shot(step, name) {
    const file = join(OUT, step, `${name}--${variant()}.png`);
    mkdirSync(dirname(file), { recursive: true });
    await browser.saveScreenshot(file);
    return file;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Polls `fn` (sync or async) every 250 ms until it returns something truthy. `what` names the awaited state in the
 * timeout error; a function is called then, so the error can carry the state reached.
 */
export const until = (what, fn, timeout = 10000) =>
    browser.waitUntil(fn, {
        timeout,
        interval: 250,
        timeoutMsg: () => `${typeof what === "function" ? what() : what}: timed out after ${timeout}ms`,
    });

/** Throws `message` unless `condition` holds. */
export function assert(condition, message) {
    if (!condition) throw new Error(message);
}

/** Collects failures that should not stop the spec at once; `check()` throws them all. */
export function failures() {
    const list = [];
    return {
        fail: (message) => list.push(message),
        check: () => assert(list.length === 0, list.join("\n")),
    };
}

/** Logs a check that needs a key the device does not hold; the spec passes without it. */
export function skipped(step, what) {
    console.log(`${step} (${variant()}): skipped: no key (${what})`);
}
