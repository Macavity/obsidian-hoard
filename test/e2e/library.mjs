// Helpers for the steps on the library functions of the Hoard view: shelves, toolbar, popovers, list view, the notes on
// disk as a whole and the device's list state. Texts are matched in English and German.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { assert, evalJs, LOADED, REPO, VAULT_PATH } from "../../scripts/lib/cli.mjs";
import { withPluginDisabled } from "../../scripts/lib/plugin-toggle.mjs";
import { pluginDataDir, writeSeed } from "../../scripts/lib/seed.mjs";
import { BASE, closePanel, count, DETAIL, mark, openPanel, setSwitch, sleep, texts, until } from "./entries.mjs";
import { click, renderFrame, type, waitForSelector } from "./ui.mjs";

export const SHELVES = ".hoard-list__shelves";
export const TABLE = ".hoard-list__table";
export const SEARCH = ".hoard-search__input";
const ROOT = join(VAULT_PATH, "Hoard");

/** Titles in the test vault (the note with invalid YAML is none). */
export const ALL_TITLES = 19;

/** Comics in the test vault. */
export const ALL_COMICS = 11;

/** The number on the count line ("19 titles"). */
export const countLine = () => Number(/\d+/.exec(evalJs("document.querySelector('.hoard-list__count-text')?.textContent ?? ''"))?.[0] ?? NaN);

/** Waits until the count line shows `n`. */
export const untilCount = (n, what = `count line ${n}`) => until(what, () => countLine() === n);

// --- notes on disk ---------------------------------------------------------------------------------------------------

function listNotes(dir = ROOT) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const path = join(dir, d.name);
        if (d.isDirectory()) return listNotes(path);
        return d.name.endsWith(".md") ? [path] : [];
    });
}

/** Every note under Hoard/ as id → text. */
export function snapshot() {
    return new Map(listNotes().map((p) => [relative(ROOT, p).slice(0, -3), readFileSync(p, "utf8")]));
}

/** The ids whose text differs between two snapshots, gone or new ones included. */
export const changedNotes = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((id) => a.get(id) !== b.get(id)).sort();

/**
 * Notes the plugin fills from the sources by itself: after it starts (Frieren's MAL id and cover from its link, Breaking
 * Bad's seasons) and when a detail view opens (Alien's TMDB id from its IMDb id). A step sees them change under it.
 */
const FILLED_BY_SOURCES = ["Anime/Frieren", "Movie/Alien", "Series/Breaking Bad"];

/** changedNotes without the notes the sources fill by themselves. */
export const ownChanges = (a, b) => changedNotes(a, b).filter((id) => !FILLED_BY_SOURCES.includes(id));

/** True once Obsidian's index holds the note at `id` as it is on disk now (or holds none when it is gone). */
function indexed(id) {
    const path = `Hoard/${id}.md`;
    const file = join(ROOT, `${id}.md`);
    const mtime = existsSync(file) ? Math.floor(statSync(file).mtimeMs) : -1;
    return evalJs(`(() => {
    const f = app.vault.getAbstractFileByPath(${JSON.stringify(path)});
    if (${mtime} < 0) return String(!f);
    // the index keeps whole milliseconds, rounded or cut off
    const near = (t) => Math.abs(t - ${mtime}) <= 1;
    return String(!!f && near(f.stat.mtime) && near(app.metadataCache.fileCache[${JSON.stringify(path)}]?.mtime ?? 0));
})()`) === "true";
}

/** Writes `text` as note `id` and waits until Obsidian has read it. */
export async function writeNote(id, text) {
    writeFileSync(join(ROOT, `${id}.md`), text);
    await until(`${id} indexed`, () => indexed(id), 15000);
}

/** Puts every note back as in `before` (changed, deleted and added ones) and waits until Obsidian has read them. */
export async function restore(before) {
    const ids = changedNotes(before, snapshot());
    for (const id of ids) {
        const file = join(ROOT, `${id}.md`);
        if (before.has(id)) writeFileSync(file, before.get(id));
        else unlinkSync(file);
    }
    for (const id of ids) await until(`${id} restored`, () => indexed(id), 15000);
    // the plugin reads the changed notes on the index event
    if (ids.length > 0) await sleep(500);
}

/** Removes `names` (file names) from the vault's local trash. */
export function emptyTrashOf(names) {
    for (const name of names) rmSync(join(VAULT_PATH, ".trash", name), { force: true });
}

/** Today minus `days` as YYYY-MM-DD in local time, as the plugin counts days. */
export function daysAgo(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// --- list state and view ---------------------------------------------------------------------------------------------

/**
 * Back to the seeded plugin data: view, filters, sort, rows and preset are device state in data.json, which outlives a
 * step. The plugin is disabled meanwhile, so it does not flush its own state over the seed.
 */
export async function resetListState() {
    closePanel();
    await withPluginDisabled(async () => writeSeed(pluginDataDir(VAULT_PATH, join(REPO, "dist"))));
    await until("plugin back", () => evalJs(LOADED) === "true", 30000);
}

/** Opens the Hoard view on its cards and waits until the shelves are drawn. */
export async function openLibrary() {
    await openPanel();
    await waitForSelector(".hoard-list__count-text");
}

const TAB_LABELS = { watchlist: ["Watchlist"], comics: ["Comics"] };

/** Switches the Hoard view to the tab `id` ("watchlist" or "comics") and waits until it is the active one. */
export async function selectTab(id) {
    await until(`tab ${id}`, () => mark(".hoard-view-tabs__tab", TAB_LABELS[id], "view-tab"));
    await click("[data-hoard-smoke='view-tab']");
    await until(`tab ${id} active`, () => evalJs("String(document.querySelector(\"[data-hoard-smoke='view-tab']\")?.getAttribute('aria-selected'))") === "true");
    await waitForSelector(".hoard-list__count-text");
}

/** Opens the Hoard view on the comics tab and waits until its shelves are drawn. */
export async function openComics() {
    await openLibrary();
    await selectTab("comics");
    await untilCount(ALL_COMICS, "comics on the count line");
}

const FINISH_DATE = ["Set finish date automatically", "Enddatum automatisch setzen"];

/**
 * Turns "Set finish date automatically" on (the vault has it off) through the settings tab; returns Hoard.base as it was,
 * for `restoreBase`.
 */
export async function finishDateOn() {
    const base = readFileSync(BASE, "utf8");
    await setSwitch("setFinishDateAutomatically", FINISH_DATE, true);
    return base;
}

/** Puts Hoard.base back; the plugin reads its settings again when it starts (`resetListState`). */
export const restoreBase = (text) => writeFileSync(BASE, text);

/** Opens the Hoard view on the comics tab and the detail view of the comic `id`. */
export async function openComicDetail(id) {
    await openComics();
    await click(await gridCard(id));
    await waitForSelector(DETAIL);
}

/** Reloads the plugin and opens the view again: what survives comes from the device's data. */
export async function reloadPlugin() {
    closePanel();
    evalJs("(app.plugins.disablePlugin('hoard').then(() => app.plugins.enablePlugin('hoard')), 'ok')");
    await sleep(500);
    await until("plugin reloaded", () => evalJs(LOADED) === "true", 30000);
    await openLibrary();
}

/** Phone: brings the actions pane of the toolbar forward (the search pane is the default). */
export async function showActions(ctx) {
    if (ctx.variant !== "phone") return;
    if (evalJs("String(document.querySelector('.hoard-toolbar__actions')?.hasAttribute('inert'))") === "true") await click(".hoard-toolbar__toggle");
    await until("actions pane active", () => evalJs("String(document.querySelector('.hoard-toolbar__actions')?.hasAttribute('inert'))") === "false");
}

/** Phone: brings the search pane forward. */
export async function showSearch(ctx) {
    if (ctx.variant !== "phone") return;
    if (evalJs("String(document.querySelector('.hoard-toolbar__search')?.hasAttribute('inert'))") === "true") await click(".hoard-toolbar__toggle");
    await until("search pane active", () => evalJs("String(document.querySelector('.hoard-toolbar__search')?.hasAttribute('inert'))") === "false");
}

/** Replaces the search with `query` (✕ first, then typed) and waits out the input delay. */
export async function search(query) {
    if (evalJs(`document.querySelector(${JSON.stringify(SEARCH)})?.value ?? ''`) !== "") await click(".hoard-search__clear");
    await click(SEARCH);
    await type(query);
    await sleep(600);
}

/** Picks the item of the open Obsidian menu (or sheet on the phone) named one of `labels`. */
export async function pickMenuItem(labels) {
    await until(`menu item ${labels[0]}`, () => mark(".menu .menu-item", labels, "menu-pick", true));
    await click("[data-hoard-smoke='menu-pick']");
    await until("menu closed", () => {
        if (count(".menu") === 0) return true;
        // the phone's sheet leaves only once its closing animation has finished
        renderFrame();
        if (count(".menu") === 0) return true;
        // a covered window runs no frames, and the menu leaves on the next one
        if (evalJs("document.visibilityState") === "hidden") evalJs("(document.querySelectorAll('.menu, .suggestion-bg').forEach((el) => el.remove()), 'ok')");
        return false;
    });
}

/** Switches the view through the view button's menu. */
export async function switchView(ctx, view) {
    // a native menu is drawn by the OS, out of reach of the page
    assert(ctx.variant === "phone" || evalJs("String(app.vault.getConfig('nativeMenus'))") === "false", "menus drawn in the page (nativeMenus: false in app.json)");
    await showActions(ctx);
    await click(".hoard-list__view");
    await pickMenuItem(view === "list" ? ["List", "Liste"] : ["Cards", "Karten"]);
    await waitForSelector(view === "list" ? ".hoard-row-table" : SHELVES);
}

/**
 * Sets a native <select>: its popup is drawn by the OS and lies outside the page, so the value is set and the change
 * event fired as a pick would.
 */
export function pickOption(selector, value) {
    const ok = evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el || ![...el.options].some((o) => o.value === ${JSON.stringify(value)})) return 'false';
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'true';
})()`);
    assert(ok === "true", `option ${value} in ${selector}`);
}

/** The element's box lies inside the window (a popover at phone width must not run off it). */
export function assertInViewport(selector) {
    const r = JSON.parse(evalJs(`(() => {
    const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return JSON.stringify({ left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: innerWidth, height: innerHeight });
})()`));
    assert(r.left >= 0 && r.right <= r.width + 0.5 && r.top >= 0, `${selector} inside the window (${JSON.stringify(r)})`);
}

// --- shelves --------------------------------------------------------------------------------------------------------

/** The shelves in order: id, header texts and the ids of a strip. */
export const shelves = () =>
    JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll('${SHELVES} > .hoard-list__shelf')].map((s) => ({
    id: s.dataset.shelf,
    headers: [...s.querySelectorAll('.hoard-shelf__header')].map((h) => h.textContent.trim()),
    strip: [...s.querySelectorAll('.hoard-shelf__strip > [data-id]')].map((c) => c.dataset.id),
})))`));

/**
 * Every grid's ids, keyed by the header over it ("" for a headless grid). The grids hold only the rows in view, so the
 * scroller is walked from top to bottom; the scroll event is fired here, as a covered window runs no frame to fire it.
 */
export async function gridIds() {
    const seen = {};
    for (let top = 0, i = 0; i < 80; i++) {
        const { grids, end, step } = JSON.parse(evalJs(`(() => {
    const scroller = document.querySelector('${SHELVES}');
    scroller.scrollTop = ${top};
    scroller.dispatchEvent(new Event('scroll'));
    const grids = [...scroller.querySelectorAll('.hoard-list__grid')].map((g) => {
        let h = g.previousElementSibling;
        while (h && !h.classList.contains('hoard-shelf__header')) h = h.previousElementSibling;
        return { header: h ? h.textContent.trim() : '', ids: [...g.querySelectorAll('.hoard-card-grid > [data-id]')].map((c) => c.dataset.id) };
    });
    return JSON.stringify({ grids, step: Math.max(1, Math.floor(scroller.clientHeight / 2)), end: scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1 });
})()`));
        for (const { header, ids } of grids) {
            seen[header] ??= [];
            for (const id of ids) if (!seen[header].includes(id)) seen[header].push(id);
        }
        if (end) break;
        top += step;
        await sleep(250);
    }
    evalJs(`(() => { const s = document.querySelector('${SHELVES}'); s.scrollTop = 0; s.dispatchEvent(new Event('scroll')); return 'ok'; })()`);
    return seen;
}

/** Scrolls the shelves until a card of `id` in a grid is drawn; returns its selector. */
export async function gridCard(id) {
    const card = `.hoard-card-grid > [data-id='${id}']`;
    await until(`grid card ${id}`, () =>
        evalJs(`(() => {
    const s = document.querySelector('${SHELVES}');
    if (s.querySelector(${JSON.stringify(card)})) return 'true';
    s.scrollTop = s.scrollTop + s.clientHeight >= s.scrollHeight - 1 ? 0 : s.scrollTop + s.clientHeight / 2;
    s.dispatchEvent(new Event('scroll'));
    return String(!!s.querySelector(${JSON.stringify(card)}));
})()`) === "true",
    );
    return card;
}

// --- list view ------------------------------------------------------------------------------------------------------

/** Every row id of the list in order: the table draws only the rows in view, so it is scrolled through. */
export async function rowIds() {
    const seen = [];
    for (let top = 0, i = 0; i < 80; i++) {
        const { ids, end, step } = JSON.parse(evalJs(`(() => {
    const t = document.querySelector('${TABLE}');
    t.scrollTop = ${top};
    t.dispatchEvent(new Event('scroll'));
    const ids = [...t.querySelectorAll('.hoard-row')].map((r) => r.dataset.rowId);
    return JSON.stringify({ ids, step: Math.max(1, Math.floor(t.clientHeight / 2)), end: t.scrollTop + t.clientHeight >= t.scrollHeight - 1 });
})()`));
        for (const id of ids) if (!seen.includes(id)) seen.push(id);
        if (end) break;
        top += step;
        await sleep(200);
    }
    evalJs(`(() => { const t = document.querySelector('${TABLE}'); t.scrollTop = 0; t.dispatchEvent(new Event('scroll')); return 'ok'; })()`);
    return seen;
}

/** Scrolls the table until the row of `id` is drawn; returns its selector. */
export async function rowOf(id) {
    const row = `${TABLE} .hoard-row[data-row-id='${id}']`;
    await until(`row ${id}`, () =>
        evalJs(`(() => {
    const t = document.querySelector('${TABLE}');
    if (t.querySelector(${JSON.stringify(row)})) return 'true';
    t.scrollTop = t.scrollTop + t.clientHeight >= t.scrollHeight - 1 ? 0 : t.scrollTop + t.clientHeight / 2;
    t.dispatchEvent(new Event('scroll'));
    return String(!!t.querySelector(${JSON.stringify(row)}));
})()`) === "true",
    );
    return row;
}

/** Header cells shown (a hidden column has no box). */
export const shownColumns = () =>
    JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll('.hoard-row-table__head-cell')].filter((c) => c.getClientRects().length > 0 && c.getBoundingClientRect().width > 0).map((c) => c.textContent.trim()))`));

export { closePanel, count, texts };
