// Spike helpers: the wdio counterparts of scripts/lib/cli.mjs (LOADED, screenshot, VAULT_PATH) and test/e2e/ui.mjs (click).
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";

const OUT = resolve(process.env.SMOKE_OUT ?? join(tmpdir(), "hoard-wdio"));

/** "phone" under emulateMobile, else "desktop". */
export const variant = () => (browser.requestedCapabilities["wdio:obsidianOptions"]?.emulateMobile ? "phone" : "desktop");

/** Counterpart of cli.mjs LOADED: layout ready, hoard loaded and enabled. */
export const loaded = () => browser.executeObsidian(({ app }) => app.workspace.layoutReady && !!app.plugins.plugins["hoard"] && app.plugins.enabledPlugins.has("hoard"));

/** The class list of <body>, e.g. to look for `is-phone`. */
export const bodyClasses = async () => ((await browser.$("body").getAttribute("class")) ?? "").split(/\s+/);

/** The temporary copy of the fixture vault this Obsidian instance has open. */
export const vaultPath = () => obsidianPage.getVaultPath();

export async function shot(step, name) {
    const file = join(OUT, step, `${name}--${variant()}.png`);
    mkdirSync(dirname(file), { recursive: true });
    await browser.saveScreenshot(file);
    return file;
}

/** A real, hit-tested click through WebDriver. */
export const click = (selector) => browser.$(selector).click();

export const waitForSelector = (selector, timeout = 10000) => browser.$(selector).waitForDisplayed({ timeout });

export const until = (what, fn, timeout = 10000) => browser.waitUntil(fn, { timeout, interval: 250, timeoutMsg: `${what}: timed out after ${timeout}ms` });
