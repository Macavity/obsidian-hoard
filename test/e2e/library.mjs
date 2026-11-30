// Helpers for the specs on the library functions of the Hoard view: shelves, toolbar, popovers, list view, the notes on
// disk as a whole. Texts are matched in English and German. Every spec file starts from its own vault copy and seed, so
// there is nothing to put back at the end.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { closePanel, count, DETAIL, mark, openPanel, scrollToCard, setSwitch } from "./entries.mjs";
import { assert, loaded, sleep, until, variant, vaultPath } from "./support.mjs";
import { click, type, waitForSelector } from "./ui.mjs";

export const SHELVES = ".hoard-list__shelves";
export const TABLE = ".hoard-list__table";
export const SEARCH = ".hoard-search__input";
const root = () => join(vaultPath(), "Hoard");

/** Titles in the test vault (the note with invalid YAML is none). */
export const ALL_TITLES = 19;

/** Comics in the test vault. */
export const ALL_COMICS = 11;

/** Books in the test vault. */
export const ALL_BOOKS = 3;

/** The number on the count line ("19 titles"), NaN without one. */
export const countLine = async () =>
    Number(/\d+/.exec(await browser.execute(() => window.document.querySelector(".hoard-list__count-text")?.textContent ?? ""))?.[0] ?? NaN);

/** Waits until the count line shows `n`. */
export const untilCount = (n, what = `count line ${n}`) => until(what, async () => (await countLine()) === n);

// --- notes on disk ---------------------------------------------------------------------------------------------------

function listNotes(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const path = join(dir, d.name);
        if (d.isDirectory()) return listNotes(path);
        return d.name.endsWith(".md") ? [path] : [];
    });
}

/** Every note under Hoard/ as id → text. */
export function snapshot() {
    const base = root();
    return new Map(listNotes(base).map((p) => [relative(base, p).slice(0, -3), readFileSync(p, "utf8")]));
}

/** The ids whose text differs between two snapshots, gone or new ones included. */
export const changedNotes = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((id) => a.get(id) !== b.get(id)).sort();

/**
 * Notes the plugin fills from the sources by itself: after it starts (Frieren's MAL id and cover from its link), when a
 * card without a cover shows (Der Schwarm's cover from Open Library) and when a detail view opens (Alien's TMDB id from
 * its IMDb id, Breaking Bad's seasons). A spec sees them change under it.
 */
const FILLED_BY_SOURCES = ["Anime/Frieren", "Movie/Alien", "Series/Breaking Bad", "Books/Der Schwarm"];

/** changedNotes without the notes the sources fill by themselves. */
export const ownChanges = (a, b) => changedNotes(a, b).filter((id) => !FILLED_BY_SOURCES.includes(id));

/** True once Obsidian's index holds the note at `id` as it is on disk now (or holds none when it is gone). */
function indexed(id) {
    const file = join(root(), `${id}.md`);
    const mtime = existsSync(file) ? Math.floor(statSync(file).mtimeMs) : -1;
    return browser.executeObsidian(
        ({ app }, path, disk) => {
            const f = app.vault.getAbstractFileByPath(path);
            if (disk < 0) return !f;
            // the index keeps whole milliseconds, rounded or cut off
            const near = (t) => Math.abs(t - disk) <= 1;
            return !!f && near(f.stat.mtime) && near(app.metadataCache.fileCache[path]?.mtime ?? 0);
        },
        `Hoard/${id}.md`,
        mtime,
    );
}

/** Writes `text` as note `id` and waits until Obsidian has read it. */
export async function writeNote(id, text) {
    writeFileSync(join(root(), `${id}.md`), text);
    await until(`${id} indexed`, () => indexed(id), 15000);
}

/** Today minus `days` as YYYY-MM-DD in local time, as the plugin counts days. */
export function daysAgo(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// --- view ------------------------------------------------------------------------------------------------------------

/** Opens the Hoard view on its cards and waits until the shelves are drawn. */
export async function openLibrary() {
    await openPanel();
    await waitForSelector(".hoard-list__count-text");
}

const TAB_LABELS = { watchlist: ["Watchlist"], comics: ["Comics"], books: ["Books", "Bücher"] };

/** Switches the Hoard view to the tab `id` ("watchlist", "comics" or "books") and waits until it is the active one. */
export async function selectTab(id) {
    await until(`tab ${id}`, () => mark(".hoard-view-tabs__tab", TAB_LABELS[id], "view-tab"));
    await click("[data-hoard-smoke='view-tab']");
    await until(`tab ${id} active`, () =>
        browser.execute(() => window.document.querySelector("[data-hoard-smoke='view-tab']")?.getAttribute("aria-selected") === "true"),
    );
    await waitForSelector(".hoard-list__count-text");
}

/** Opens the Hoard view on the comics tab and waits until the count line shows every comic. */
export async function openComics() {
    await openLibrary();
    await selectTab("comics");
    await untilCount(ALL_COMICS, "comics on the count line");
}

/** Opens the Hoard view on the books tab and waits until the count line shows every book. */
export async function openBooks() {
    await openLibrary();
    await selectTab("books");
    await untilCount(ALL_BOOKS, "books on the count line");
}

const FINISH_DATE = ["Set finish date automatically", "Enddatum automatisch setzen"];

/** Turns "Set finish date automatically" on (the vault has it off) through the settings tab. */
export const finishDateOn = () => setSwitch("setFinishDateAutomatically", FINISH_DATE, true);

/** Opens the Hoard view on the comics tab and the detail view of the comic `id`. */
export async function openComicDetail(id) {
    await openComics();
    await click(await gridCard(id));
    await waitForSelector(DETAIL);
}

/** Disables and enables the plugin and opens the view again: what survives comes from the device's data. */
export async function reloadPlugin() {
    await closePanel();
    await obsidianPage.disablePlugin("hoard");
    await obsidianPage.enablePlugin("hoard");
    await until("plugin reloaded", loaded, 30000);
    await openLibrary();
}

/** True while the toolbar pane `pane` ("actions" or "search") is inert, i.e. not the one in front. */
const inert = (pane) => browser.execute((sel) => window.document.querySelector(sel)?.hasAttribute("inert"), `.hoard-toolbar__${pane}`);

async function showPane(pane) {
    if (variant() !== "phone") return;
    if ((await inert(pane)) === true) await click(".hoard-toolbar__toggle");
    await until(`${pane} pane active`, async () => (await inert(pane)) === false);
}

/** Phone: brings the actions pane of the toolbar forward (the search pane is the default). No-op on desktop. */
export const showActions = () => showPane("actions");

/** Phone: brings the search pane forward. No-op on desktop. */
export const showSearch = () => showPane("search");

/** Replaces the search with `query` (✕ first, then typed) and waits out the input delay. */
export async function search(query) {
    const current = await browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", SEARCH);
    if (current !== "") await click(".hoard-search__clear");
    await click(SEARCH);
    await type(query);
    await sleep(600);
}

/** Picks the item of the open Obsidian menu (or sheet on the phone) whose text contains one of `labels`. */
export async function pickMenuItem(labels) {
    await until(`menu item ${labels[0]}`, () => mark(".menu .menu-item", labels, "menu-pick", true));
    await click("[data-hoard-smoke='menu-pick']");
    await until("menu closed", async () => (await count(".menu")) === 0);
}

/** Switches the view ("list" or "cards") through the view button's menu. */
export async function switchView(view) {
    // a native menu is drawn by the OS, out of reach of the page
    const native = await browser.executeObsidian(({ app }) => app.vault.getConfig("nativeMenus"));
    assert(variant() === "phone" || native === false, "menus drawn in the page (nativeMenus: false in app.json)");
    await showActions();
    await click(".hoard-list__view");
    await pickMenuItem(view === "list" ? ["List", "Liste"] : ["Cards", "Karten"]);
    await waitForSelector(view === "list" ? ".hoard-row-table" : SHELVES);
}

/**
 * Sets a native <select>: its popup is drawn by the OS and lies outside the page, so the value is set and the change
 * event fired as a pick would.
 */
export async function pickOption(selector, value) {
    const ok = await browser.execute(
        (sel, v) => {
            const el = window.document.querySelector(sel);
            if (!el || ![...el.options].some((o) => o.value === v)) return false;
            el.value = v;
            el.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
        },
        selector,
        value,
    );
    assert(ok, `option ${value} in ${selector}`);
}

/** The element's box lies inside the window (a popover at phone width must not run off it). */
export async function assertInViewport(selector) {
    const r = await browser.execute((sel) => {
        const b = window.document.querySelector(sel).getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: window.innerWidth, height: window.innerHeight };
    }, selector);
    assert(r.left >= 0 && r.right <= r.width + 0.5 && r.top >= 0, `${selector} inside the window (${JSON.stringify(r)})`);
}

// --- shelves --------------------------------------------------------------------------------------------------------

/** The shelves in order: id, header texts and the ids of a strip. */
export const shelves = () =>
    browser.execute((sel) =>
        [...window.document.querySelectorAll(`${sel} > .hoard-list__shelf`)].map((s) => ({
            id: s.dataset.shelf,
            headers: [...s.querySelectorAll(".hoard-shelf__header")].map((h) => h.textContent.trim()),
            strip: [...s.querySelectorAll(".hoard-shelf__strip > [data-id]")].map((c) => c.dataset.id),
        })),
    SHELVES);

/** Sets the scrollTop of the first element matching `selector`. */
const scrollTo = (selector, top) =>
    browser.execute(
        (sel, t) => {
            window.document.querySelector(sel).scrollTop = t;
        },
        selector,
        top,
    );

/**
 * Walks the scroller `selector` from top to bottom in half-screen steps and hands `read()`'s result of each position to
 * `collect`; scrolls back to the top at the end. Lists draw only the rows in view, and redraw after the scroll event.
 */
async function walk(selector, read, collect) {
    for (let top = 0, i = 0; i < 80; i++) {
        await scrollTo(selector, top);
        await sleep(250);
        const { end, step } = await browser.execute((sel) => {
            const s = window.document.querySelector(sel);
            return { step: Math.max(1, Math.floor(s.clientHeight / 2)), end: s.scrollTop + s.clientHeight >= s.scrollHeight - 1 };
        }, selector);
        collect(await read());
        if (end) break;
        top += step;
    }
    await scrollTo(selector, 0);
    await sleep(250);
}

/** Every grid's ids, keyed by the header over it ("" for a headless grid). The grids hold only the rows in view. */
export async function gridIds() {
    const seen = {};
    const read = () =>
        browser.execute((sel) =>
            [...window.document.querySelectorAll(`${sel} .hoard-list__grid`)].map((g) => {
                let h = g.previousElementSibling;
                while (h && !h.classList.contains("hoard-shelf__header")) h = h.previousElementSibling;
                return { header: h ? h.textContent.trim() : "", ids: [...g.querySelectorAll(".hoard-card-grid > [data-id]")].map((c) => c.dataset.id) };
            }),
        SHELVES);
    await walk(SHELVES, read, (grids) => {
        for (const { header, ids } of grids) {
            seen[header] ??= [];
            for (const id of ids) if (!seen[header].includes(id)) seen[header].push(id);
        }
    });
    return seen;
}

/** Scrolls the shelves until a card of `id` in a grid is drawn; returns its selector. */
export const gridCard = scrollToCard;

// --- list view ------------------------------------------------------------------------------------------------------

/** Every row id of the list in order: the table draws only the rows in view, so it is scrolled through. */
export async function rowIds() {
    const seen = [];
    const read = () => browser.execute((sel) => [...window.document.querySelectorAll(`${sel} .hoard-row`)].map((r) => r.dataset.rowId), TABLE);
    await walk(TABLE, read, (ids) => {
        for (const id of ids) if (!seen.includes(id)) seen.push(id);
    });
    return seen;
}

/** Scrolls the table until the row of `id` is drawn; returns its selector. */
export async function rowOf(id) {
    const row = `${TABLE} .hoard-row[data-row-id='${id}']`;
    await until(`row ${id}`, () =>
        browser.execute(
            (table, sel) => {
                const t = window.document.querySelector(table);
                if (t.querySelector(sel)) return true;
                t.scrollTop = t.scrollTop + t.clientHeight >= t.scrollHeight - 1 ? 0 : t.scrollTop + t.clientHeight / 2;
                t.dispatchEvent(new Event("scroll"));
                return !!t.querySelector(sel);
            },
            TABLE,
            row,
        ),
    );
    return row;
}

/** Header cells shown (a hidden column has no box). */
export const shownColumns = () =>
    browser.execute(() =>
        [...window.document.querySelectorAll(".hoard-row-table__head-cell")]
            .filter((c) => c.getClientRects().length > 0 && c.getBoundingClientRect().width > 0)
            .map((c) => c.textContent.trim()),
    );
