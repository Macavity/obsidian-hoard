// Helpers for the specs that work on entries of the test vault: notes on disk, the Hoard view, the detail view and the
// sources settings. Selectors are the plugin's own classes; texts are matched in English and German.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { browser } from "@wdio/globals";
import { assert, until, vaultPath } from "./support.mjs";
import { click, count, texts, waitForSelector } from "./ui.mjs";

export { count, texts };

const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
/** The card view's scroller: every shelf and grid sits in it. */
const SCROLLER = ".hoard-list__shelves";
export const DETAIL = ".modal .hoard-detail";

/** The note `id` ("Movie/Unseen") in this variant's vault copy. */
export const fileOf = (id) => join(vaultPath(), "Hoard", `${id}.md`);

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

/** The keys whose value differs between two property maps, gone or new ones included, sorted. */
export const changedKeys = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();

/** Closes every Hoard view. */
export const closePanel = () => browser.executeObsidian(({ app }, view) => app.workspace.detachLeavesOfType(view), VIEW);

/**
 * Waits until Obsidian's metadata cache holds every note of the vault. A fresh vault copy is still being indexed when
 * the plugin starts: the plugin reads what is indexed then and takes the rest as it comes, so a view opened too early
 * misses titles for a moment.
 */
export const untilIndexed = () =>
    until("vault indexed", () => browser.executeObsidian(({ app }) => app.vault.getMarkdownFiles().every((f) => !!app.metadataCache.getFileCache(f))), 30000);

/** Opens the Hoard view afresh (an open one is closed first) on a fully indexed vault and waits for its add button. */
export async function openPanel() {
    await until("open command", () => browser.executeObsidian(({ app }, id) => !!app.commands.commands[id], COMMAND), 30000);
    await untilIndexed();
    await closePanel();
    await browser.executeObsidianCommand(COMMAND);
    await waitForSelector(".hoard-list__add");
}

/**
 * Scrolls the shelves a screen at a time until a grid holds the card of `id` (a grid holds only the rows in view), from
 * the top again after the end; returns its selector. The phone's single column makes the shelves long.
 */
export async function scrollToCard(id) {
    const card = `.hoard-card-grid > [data-id='${id}']`;
    await until(
        `card ${id}`,
        () =>
            browser.execute(
                (scroller, sel) => {
                    const body = window.document.querySelector(scroller);
                    if (!body) return false;
                    if (body.querySelector(sel)) return true;
                    body.scrollTop = body.scrollTop + body.clientHeight >= body.scrollHeight - 1 ? 0 : body.scrollTop + body.clientHeight;
                    return false;
                },
                SCROLLER,
                card,
            ),
        30000,
    );
    return card;
}

/** Opens the Hoard view and the detail view of `id`. */
export async function openDetail(id) {
    await openPanel();
    await click(await scrollToCard(id));
    await waitForSelector(DETAIL);
}

/**
 * Marks the first element matching `selector` whose text is one of `labels` (or contains one, with `partial`) as
 * `data-hoard-smoke=<name>`, so a selector can reach it; false when there is none.
 */
export const mark = (selector, labels, name, partial = false) =>
    browser.execute(
        (sel, wanted, smoke, part) => {
            const doc = window.document;
            const hit = [...doc.querySelectorAll(sel)].find((el) => {
                const text = el.textContent.trim();
                return wanted.some((l) => (part ? text.includes(l) : text === l));
            });
            if (!hit) return false;
            doc.querySelectorAll(`[data-hoard-smoke='${smoke}']`).forEach((el) => el.removeAttribute("data-hoard-smoke"));
            hit.setAttribute("data-hoard-smoke", smoke);
            return true;
        },
        selector,
        labels,
        name,
        partial,
    );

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

/** True when no element matches `selector`. */
export const gone = async (selector) => (await count(selector)) === 0;

/** True when a notice with one of `labels` in its text is shown. */
export const noticeShown = async (labels) => (await texts(".notice")).some((text) => labels.some((l) => text.includes(l)));

/** Waits until the element lies horizontally inside the window: the phone slides the settings pane in. */
export const untilInView = (selector) =>
    until(`${selector} in view`, () =>
        browser.execute((sel) => {
            const el = window.document.querySelector(sel);
            if (!el) return false;
            const r = el.getBoundingClientRect();
            return r.left >= 0 && r.right <= window.innerWidth;
        }, selector),
    );

/** Opens the Hoard settings tab in the main window (the test vault's app.json turns the popout off). */
export async function openSettings() {
    assert(!(await browser.executeObsidian(({ app }) => app.setting.shouldUsePopout())), "settings open in the main window (settingsPopoutWindow: false in app.json)");
    await browser.executeObsidian(({ app }) => {
        app.setting.open();
        app.setting.openTabById("hoard");
    });
    await until("sources rows", () => markSourceRow("TMDB", "row-tmdb"));
    await untilInView("[data-hoard-smoke='row-tmdb']");
}

/** Closes the settings and waits until the phone has removed them and their backdrop, which would cover what comes next. */
async function closeSettings() {
    await browser.executeObsidian(({ app }) => app.setting.close());
    await until("settings closed", () => gone(".modal-container, .modal-bg"));
}

/** Marks the settings row named one of `names` (a string or a list) with `data-hoard-smoke=<smoke>`. */
export async function markSourceRow(names, smoke) {
    if (!(await mark(".setting-item .setting-item-name", [names].flat(), `${smoke}-name`))) return false;
    return browser.execute((s) => {
        const row = window.document.querySelector(`[data-hoard-smoke='${s}-name']`).closest(".setting-item");
        row.setAttribute("data-hoard-smoke", s);
        return true;
    }, smoke);
}

const NO_KEY = ["No key", "Kein Key"];

/** Whether this device holds the key of `source` ("TMDB" or "OMDb"), read from the status line on the sources page. */
export async function hasKey(source) {
    await openSettings();
    try {
        await until(`${source} row`, () => markSourceRow(source, "key-probe"));
        const status = await browser.execute(() => window.document.querySelector("[data-hoard-smoke='key-probe'] .hoard-source-status")?.textContent ?? "");
        return !NO_KEY.includes(status);
    } finally {
        await closeSettings();
    }
}

/** The synced settings in this variant's vault copy: the `hoard:` block of Hoard.base. */
export const baseFile = () => join(vaultPath(), "Hoard", "Hoard.base");

/**
 * Sets the switch of the settings row named one of `labels` to `on` through the settings tab, waits until the line
 * `  <key>: <on>` is in Hoard.base and closes the settings.
 */
export async function setSwitch(key, labels, on) {
    await openSettings();
    try {
        await until(`row ${labels[0]}`, () => markSourceRow(labels, "switch-row"));
        const box = "[data-hoard-smoke='switch-row'] .checkbox-container";
        await untilInView(box);
        const enabled = await browser.execute((sel) => window.document.querySelector(sel)?.classList.contains("is-enabled") ?? false, box);
        if (enabled !== on) await click(box);
        await until(`${key}: ${on} in Hoard.base`, () => readFileSync(baseFile(), "utf8").includes(`  ${key}: ${on}\n`), 15000);
    } finally {
        await closeSettings();
    }
}
