// Helpers for the steps that work on entries of the test vault: notes on disk, the Hoard view, the detail view and the
// sources settings. Selectors are the plugin's own classes; texts are matched in English and German.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, VAULT_PATH, waitFor } from "../../scripts/lib/cli.mjs";
import { click, renderFrame, waitForSelector } from "./ui.mjs";

const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
/** The card view's scroller: every shelf and grid sits in it. */
const SCROLLER = ".hoard-list__shelves";
export const DETAIL = ".modal .hoard-detail";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fileOf = (id) => join(VAULT_PATH, "Hoard", `${id}.md`);

/** waitFor with the awaited state in its error. */
export async function until(what, fn, timeoutMs = 10000) {
    try {
        return await waitFor(fn, timeoutMs, 250);
    } catch (e) {
        throw new Error(`${what}: ${e.message}`);
    }
}

/** Properties as raw `key: value` text (nested lines kept), their order, and the body after the closing `---`. */
export const readNote = (id) => parseNote(readFileSync(fileOf(id), "utf8"));

/** readNote on a note's text. */
export function parseNote(text) {
    const end = text.indexOf("\n---\n", 4);
    const props = new Map();
    let key = null;
    for (const line of text.slice(4, end).split("\n")) {
        const m = /^([^\s:][^:]*):(.*)$/.exec(line);
        if (m) {
            key = m[1];
            props.set(key, m[2].trim());
        } else if (key) props.set(key, `${props.get(key)}\n${line}`);
    }
    return { text, props, body: text.slice(end + 5) };
}

/** The items of a block list property (`  - a`), quotes stripped. */
export const listOf = (raw) =>
    (raw ?? "")
        .split("\n")
        .slice(1)
        .map((l) => /^\s*-\s*"?(.*?)"?$/.exec(l)?.[1] ?? "")
        .filter((s) => s !== "");

export const changedKeys = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();

const known = (id) => evalJs(`String(!!app.vault.getAbstractFileByPath('Hoard/${id}.md'))`) === "true";

/** Writes the note back when it changed and waits until Obsidian has read it again. */
export async function restoreNote(id, text) {
    if (readFileSync(fileOf(id), "utf8") === text) return;
    writeFileSync(fileOf(id), text);
    const stamp = readNote(id).props.get("Date Modified");
    await waitFor(() => evalJs(`String(app.metadataCache.getCache('Hoard/${id}.md')?.frontmatter?.['Date Modified'])`) === stamp, 15000, 250);
}

/** Deletes a note the step created and waits until Obsidian dropped it. */
export async function removeNote(id) {
    if (existsSync(fileOf(id))) unlinkSync(fileOf(id));
    await waitFor(() => !known(id), 15000, 250);
}

export async function openPanel() {
    await waitFor(() => evalJs(`String(!!app.commands.commands['${COMMAND}'])`) === "true", 30000, 250);
    closePanel();
    evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
    await waitForSelector(".hoard-list__add");
}

export const closePanel = () => evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);

/**
 * Scrolls the shelves until a grid holds the card of `id` (a grid holds only the visible rows). Chromium fires the scroll
 * event on the next frame, which a covered window never runs: it is fired here, as that frame would.
 */
export async function scrollToCard(id) {
    const card = `.hoard-card-grid > [data-id='${id}']`;
    await until(`card ${id}`, () =>
        evalJs(`(() => {
    const body = document.querySelector(${JSON.stringify(SCROLLER)});
    if (!body) return 'false';
    if (body.querySelector(${JSON.stringify(card)})) return 'true';
    body.scrollTop = body.scrollTop + body.clientHeight / 2 >= body.scrollHeight - body.clientHeight ? 0 : body.scrollTop + body.clientHeight / 2;
    body.dispatchEvent(new Event('scroll'));
    return String(!!body.querySelector(${JSON.stringify(card)}));
})()`) === "true",
    );
    return card;
}

/** Opens the Hoard view and the detail view of `id`. */
export async function openDetail(id) {
    await openPanel();
    await click(await scrollToCard(id));
    await waitForSelector(DETAIL);
}

/** Number of elements matching `selector`. */
export const count = (selector) => Number(evalJs(`String(document.querySelectorAll(${JSON.stringify(selector)}).length)`));

/** Trimmed texts of the elements matching `selector`. */
export const texts = (selector) => JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => el.textContent.trim()))`));

/** Marks the first element matching `selector` whose text is one of `labels` (or contains one, with `partial`). */
export function mark(selector, labels, name, partial = false) {
    return (
        evalJs(`(() => {
    const labels = ${JSON.stringify(labels)};
    const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => {
        const text = el.textContent.trim();
        return labels.some((l) => (${partial} ? text.includes(l) : text === l));
    });
    if (!hit) return 'false';
    document.querySelectorAll("[data-hoard-smoke='${name}']").forEach((el) => el.removeAttribute('data-hoard-smoke'));
    hit.setAttribute('data-hoard-smoke', '${name}');
    return 'true';
})()`) === "true"
    );
}

/**
 * Marks an element with `markFn` and clicks it by `selector`. The detail view repaints when source data arrives, and
 * the repaint drops a mark set just before: marking and clicking are then done again.
 */
export async function clickMarked(what, markFn, selector, timeoutMs = 10000) {
    const end = Date.now() + timeoutMs;
    for (;;) {
        await until(what, markFn, timeoutMs);
        try {
            await click(selector);
            return;
        } catch (e) {
            if (!String(e.message).endsWith(": missing") || Date.now() > end) throw e;
        }
    }
}

/** True once the element is gone, a frame rendered if needed. */
export function gone(selector) {
    const none = () => count(selector) === 0;
    if (none()) return true;
    renderFrame();
    return none();
}

/** True when a notice with one of `labels` in its text is shown. */
export const noticeShown = (labels) => texts(".notice").some((text) => labels.some((l) => text.includes(l)));

/**
 * Renders frames until the element is inside the viewport. The phone slides the settings pane in, and a window that
 * paints no frames leaves it off-screen (where a hit test finds nothing) until one is rendered.
 */
export async function untilInView(selector) {
    const inView = () => evalJs(`String((() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })())`) === "true";
    await until(`${selector} in view`, () => {
        renderFrame();
        return inView();
    });
}

/** Opens the Hoard settings tab in the main window (the test vault's app.json turns the popout off). */
export async function openSettings() {
    assert(evalJs("String(app.setting.shouldUsePopout())") !== "true", "settings open in the main window (settingsPopoutWindow: false in app.json)");
    evalJs("(app.setting.open(), app.setting.openTabById('hoard'), 'ok')");
    await until("sources rows", () => markSourceRow("TMDB", "row-tmdb"));
    await untilInView("[data-hoard-smoke='row-tmdb']");
}

/** Marks the settings row named one of `names` with `data-hoard-smoke=<smoke>`. */
export function markSourceRow(names, smoke) {
    return mark(".setting-item .setting-item-name", [names].flat(), `${smoke}-name`) && evalJs(`(() => {
    const row = document.querySelector("[data-hoard-smoke='${smoke}-name']").closest('.setting-item');
    row.setAttribute('data-hoard-smoke', '${smoke}');
    return 'true';
})()`) === "true";
}

/** The synced settings: the `hoard:` block of Hoard.base. */
export const BASE = join(VAULT_PATH, "Hoard", "Hoard.base");

/**
 * Sets the switch of the settings row named one of `labels` to `on` through the settings tab and waits until the line
 * `  <key>: <on>` is in Hoard.base. The file is the caller's to put back (and the plugin's to read again, by a reload).
 */
export async function setSwitch(key, labels, on) {
    await openSettings();
    try {
        await until(`row ${labels[0]}`, () => markSourceRow(labels, "switch-row"));
        await untilInView("[data-hoard-smoke='switch-row'] .checkbox-container");
        const enabled = () => evalJs("String(document.querySelector(\"[data-hoard-smoke='switch-row'] .checkbox-container\")?.classList.contains('is-enabled'))") === "true";
        if (enabled() !== on) await click("[data-hoard-smoke='switch-row'] .checkbox-container");
        await until(`${key}: ${on} in Hoard.base`, () => readFileSync(BASE, "utf8").includes(`  ${key}: ${on}\n`), 15000);
    } finally {
        evalJs("(app.setting.close(), 'ok')");
        // the phone removes the closed settings and their backdrop some frames later, and a covered window runs none
        await until("settings closed", () => gone(".modal-container, .modal-bg"));
    }
}

const NO_KEY = ["No key", "Kein Key"];

/** Whether this device holds the key of `source` ("TMDB" or "OMDb"), read from the status line on the sources page. */
export async function hasKey(source) {
    await openSettings();
    try {
        await until(`${source} row`, () => markSourceRow(source, "key-probe"));
        const status = evalJs(`document.querySelector("[data-hoard-smoke='key-probe'] .hoard-source-status")?.textContent ?? ''`);
        return !NO_KEY.includes(status);
    } finally {
        evalJs("(app.setting.close(), 'ok')");
        // the phone removes the closed settings and their backdrop some frames later, and a covered window runs none:
        // frames are rendered until they are gone, or the backdrop covers what the step clicks next
        await until("settings closed", () => gone(".modal-container, .modal-bg"));
    }
}

/** Logs a check that needs a key the device does not hold; the step passes without it. */
export function skipped(ctx, step, what) {
    console.log(`${step} (${ctx.variant}): skipped: no key (${what})`);
}
