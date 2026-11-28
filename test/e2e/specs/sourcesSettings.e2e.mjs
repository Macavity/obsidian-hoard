// Step "sourcesSettings": the settings tab has the group "Sources": TMDB and OMDb with a SecretComponent
// (the secret picker, no text field), a Test button and their status, Cinemeta without a key, the Tenrai endpoint (empty = Tenrai) and key, and
// "Refresh all titles". Tenrai needs no key, so its test runs on every device and reports "Working"; TMDB and OMDb are
// tested when the device holds their key. "Refresh all titles" asks first, with the number of titles; the spec cancels.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { mark, markSourceRow, openSettings } from "../entries.mjs";
import { shot, skipped, sleep, until } from "../support.mjs";
import { click, count, texts } from "../ui.mjs";

const STEP = "sourcesSettings";
const ROWS = {
    tmdb: ["TMDB"],
    omdb: ["OMDb"],
    cinemeta: ["Cinemeta"],
    endpoint: ["Tenrai endpoint", "Tenrai-Endpoint"],
    tenraiKey: ["Tenrai key", "Tenrai-Key"],
    refreshAll: ["Refresh all titles", "Alle Titel auffrischen"],
};
const NO_KEY = ["No key", "Kein Key"];
const KEY_SET = ["Key set · not tested", "Key gesetzt · ungetestet"];
const WORKING = ["Working", "Funktioniert"];
const CANCEL = ["Cancel", "Abbrechen"];

const row = (name) => `[data-hoard-smoke='row-${name}']`;
const status = (name) => browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", `${row(name)} .hoard-source-status`);
/** The value or type of the first input in the row, `missing` without one. */
const input = (name, prop) => browser.execute((sel, p) => window.document.querySelector(sel)?.[p] ?? "missing", `${row(name)} input`, prop);

/** Clicks Hoard's Test button (the last control of the row; the picker's button comes first) and waits for "Working". */
async function test(name) {
    await click(`${row(name)} .setting-item-control > button:last-child`);
    let last = "";
    await until(
        () => `${name} test says Working (status: ${last})`,
        async () => WORKING.includes((last = await status(name))),
        30000,
    );
}

const showTmdbRow = async () => {
    await browser.execute((sel) => window.document.querySelector(sel).scrollIntoView({ block: "start" }), row("tmdb"));
    await sleep(300);
};

describe(STEP, () => {
    it("shows the sources group with secret pickers, statuses, Cinemeta without a key and an empty endpoint", async () => {
        await openSettings();
        for (const [name, labels] of Object.entries(ROWS)) await until(`row ${labels[0]}`, () => markSourceRow(labels, `row-${name}`));
        for (const name of ["tmdb", "omdb", "tenraiKey"]) {
            expect(`${name}: ${await count(`${row(name)} .setting-secret-value`)}`).toBe(`${name}: 1`);
            expect(`${name}: ${await count(`${row(name)} input`)}`).toBe(`${name}: 0`);
        }
        for (const name of ["tmdb", "omdb"]) expect([...NO_KEY, ...KEY_SET]).toContain(await status(name));
        // Cinemeta has no key picker
        expect(await count(`${row("cinemeta")} input`)).toBe(0);
        // the endpoint is empty (Tenrai)
        expect(await input("endpoint", "value")).toBe("");
        expect(await status("endpoint")).not.toBe("");
        await showTmdbRow();
        await shot(STEP, "sources");
    });

    it("tests Tenrai, and TMDB and OMDb when the device holds their key", async () => {
        await test("tenraiKey");
        for (const name of ["tmdb", "omdb"]) {
            if (NO_KEY.includes(await status(name))) skipped(STEP, `${name} key test`);
            else await test(name);
        }
        await showTmdbRow();
        await shot(STEP, "tested");
    });

    it('"Refresh all titles" asks with the number of titles; Cancel leaves everything as it is', async () => {
        await click(`${row("refreshAll")} button`);
        await until("refresh question", async () => (await count(".modal-container")) === 2);
        const body = (await texts(".modal-container:last-child .modal-content")).join(" ");
        // the question names the number of titles
        expect(body).toMatch(/\d+/);
        await shot(STEP, "refresh-question");
        await until("cancel button", () => mark(".modal-container:last-child button", CANCEL, "cancel"));
        await click("[data-hoard-smoke='cancel']");
        await until("question closed", async () => (await count(".modal-container")) === 1);
    });
});
