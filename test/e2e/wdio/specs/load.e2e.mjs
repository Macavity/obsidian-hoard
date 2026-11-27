// Port of test/e2e/steps/load.mjs: Obsidian loads and enables the plugin built from this checkout.
// Also measures what the spike asks for: time per reload, time per vault reset, and whether the Obsidian CLI answers.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { bodyClasses, loaded, shot, until, variant, vaultPath } from "../support.mjs";

const timed = async (label, fn) => {
    const start = Date.now();
    await fn();
    console.log(`[spike] ${variant()} ${label}: ${Date.now() - start}ms`);
};

describe("load", () => {
    it("loads and enables the plugin of this checkout", async () => {
        await until("plugin loaded", loaded, 30000);
        const { id, version } = await browser.executeObsidian(({ app }) => app.plugins.plugins["hoard"].manifest);
        expect(id).toBe("hoard");
        expect(version).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
        await shot("load", "loaded");
    });

    it("runs in the wanted variant on a copy of the fixture vault with the seed", async () => {
        const phone = variant() === "phone";
        expect((await bodyClasses()).includes("is-phone")).toBe(phone);
        expect(await browser.executeObsidian(({ app }) => app.isMobile)).toBe(phone);
        const size = await browser.execute(() => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio }));
        console.log(`[spike] ${variant()} viewport: ${JSON.stringify(size)}; vault: ${vaultPath()}`);
        if (phone) expect(size).toEqual({ w: 360, h: 800, dpr: 2 });
        expect(vaultPath()).not.toBe(join(process.cwd(), "hoard-test-vault"));
        expect(existsSync(join(vaultPath(), "Hoard", "Series", "Severance.md"))).toBe(true);
        // the plugin may already have written its settings over the installed seed: the staged copy is what was installed
        const seed = readFileSync(join("scripts", "fixtures", "hoard-data.json"), "utf8");
        expect(readFileSync(join("node_modules", ".cache", "hoard-wdio", "plugin", "data.json"), "utf8")).toBe(seed);
        expect(existsSync(join(vaultPath(), ".obsidian", "plugins", "hoard", "data.json"))).toBe(true);
    });

    it("measures reload, vault reset and the CLI", async () => {
        await timed("resetVault", () => obsidianPage.resetVault());
        await timed("reloadObsidian", () => browser.reloadObsidian());
        expect(await loaded()).toBe(true);
        expect((await bodyClasses()).includes("is-phone")).toBe(variant() === "phone");
        try {
            const { stdout } = await obsidianPage.runObsidianCli(["eval", "code=String(app.vault.getName())"]);
            console.log(`[spike] ${variant()} cli eval: ${stdout.trim()}`);
        } catch (e) {
            console.log(`[spike] ${variant()} cli failed: ${e instanceof Error ? e.message : String(e)}`);
        }
    });
});
