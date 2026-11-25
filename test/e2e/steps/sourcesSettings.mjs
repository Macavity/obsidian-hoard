// Step "sourcesSettings": the settings tab has the group "Sources": TMDB and OMDb with a masked key field, a Test
// button and their status, Cinemeta without a key, the Tenrai endpoint (empty = Tenrai) and key, and "Refresh all
// titles". Tenrai needs no key, so its test runs on every device and reports "Working"; TMDB and OMDb are tested when
// the device holds their key. "Refresh all titles" asks first, with the number of titles; the step cancels.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { count, markSourceRow, openSettings, skipped, sleep, texts, until } from "../entries.mjs";
import { click, closeModals, renderFrame } from "../ui.mjs";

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
const status = (name) => evalJs(`document.querySelector(${JSON.stringify(`${row(name)} .hoard-source-status`)})?.textContent ?? ''`);

async function markRows() {
    for (const [name, labels] of Object.entries(ROWS)) await until(`row ${labels[0]}`, () => markSourceRow(labels, `row-${name}`));
}

/** Clicks Test in the row and waits for "Working". */
async function test(name) {
    await click(`${row(name)} button`);
    await until(`${name} test says Working (status: ${status(name)})`, () => WORKING.includes(status(name)), 30000);
}

function checkRows() {
    for (const name of ["tmdb", "omdb", "tenraiKey"]) {
        assert(evalJs(`document.querySelector(${JSON.stringify(`${row(name)} input`)})?.type ?? ''`) === "password", `${name} key is masked`);
    }
    for (const name of ["tmdb", "omdb"]) assert([...NO_KEY, ...KEY_SET].includes(status(name)), `${name} status: ${status(name)}`);
    assert(count(`${row("cinemeta")} input`) === 0, "Cinemeta has no key field");
    assert(evalJs(`document.querySelector(${JSON.stringify(`${row("endpoint")} input`)})?.value ?? 'missing'`) === "", "the endpoint is empty (Tenrai)");
    assert(status("endpoint") !== "", "endpoint status");
}

/** "Refresh all titles" asks with the number of titles; Cancel leaves everything as it is. */
async function refreshAllAsks(ctx) {
    await click(`${row("refreshAll")} button`);
    await until("refresh question", () => count(".modal-container") === 2);
    const body = texts(".modal-container:last-child .modal-content").join(" ");
    assert(/\d+/.test(body), `the question names the number of titles: ${body}`);
    ctx.shot("refresh-question");
    await until("cancel button", () =>
        evalJs(`(() => {
    const btn = [...document.querySelectorAll('.modal-container:last-child button')].find((b) => ${JSON.stringify(CANCEL)}.includes(b.textContent.trim()));
    if (!btn) return 'false';
    btn.setAttribute('data-hoard-smoke', 'cancel');
    return 'true';
})()`) === "true",
    );
    await click("[data-hoard-smoke='cancel']");
    await until("question closed", () => {
        renderFrame();
        return count(".modal-container") === 1;
    });
}

async function run(ctx) {
    try {
        await openSettings();
        await markRows();
        checkRows();
        evalJs(`(document.querySelector(${JSON.stringify(row("tmdb"))}).scrollIntoView({ block: 'start' }), 'ok')`);
        await sleep(300);
        ctx.shot("sources");
        await test("tenraiKey");
        for (const name of ["tmdb", "omdb"]) {
            if (NO_KEY.includes(status(name))) skipped(ctx, "sourcesSettings", `${name} key test`);
            else await test(name);
        }
        evalJs(`(document.querySelector(${JSON.stringify(row("tmdb"))}).scrollIntoView({ block: 'start' }), 'ok')`);
        await sleep(300);
        ctx.shot("tested");
        await refreshAllAsks(ctx);
    } finally {
        await closeModals();
    }
}

export const sourcesSettingsStep = { name: "sourcesSettings", run };
