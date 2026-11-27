// Step "comicsSearch": the Comics tab narrows with the search box (a field with a phrase, `author:`, and a number range,
// `chapters:>29`, each leave exactly the expected comics; ✕ brings all back). The filter popover hides the one completed
// comic and clears again. The rows dialog switches "By status" on: the buckets hold every comic once and their headers
// add up. The list view shows the comic's row, and a row click opens its detail view. Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, count, mark } from "../entries.mjs";
import { ALL_COMICS, assertInViewport, countLine, gridIds, openComics, ownChanges, rowOf, search, SEARCH, shelves, showActions, showSearch, snapshot, switchView, untilCount } from "../library.mjs";
import { failures, shot, sleep, until } from "../support.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const STEP = "comicsSearch";
const PANEL = ".hoard-filter-panel";
const DIALOG = ".modal .hoard-shelf-customize";
const CASES = [
    { query: 'author:"Mira Okada"', ids: ["Comics/Ember Road"] },
    { query: "chapters:>29", ids: ["Comics/Ember Road", "Comics/Finished Saga"] },
];
const STATUS = ["Status"];
const COMPLETED = ["Completed", "Abgeschlossen"];
const BY_STATUS = ["By status", "Nach Status"];
const OPEN = "Comics/Ember Road";

/** Every id shown in a grid or strip. */
async function shownIds() {
    const fromGrids = Object.values(await gridIds()).flat();
    const fromStrips = (await shelves()).flatMap((s) => s.strip);
    return [...new Set([...fromGrids, ...fromStrips])].sort();
}

/** Marks the dialog row named one of `labels`. */
const markRow = (labels, name) =>
    browser.execute(
        (dialog, wanted, smoke) => {
            const row = [...window.document.querySelectorAll(`${dialog} .hoard-shelf-customize__row`)].find((r) =>
                wanted.includes(r.querySelector(".hoard-shelf-customize__name").textContent.trim()),
            );
            if (!row) return false;
            row.setAttribute("data-hoard-smoke", smoke);
            return true;
        },
        DIALOG,
        labels,
        name,
    );

describe(STEP, () => {
    /** Every note before the spec: none may change. */
    let before;

    it("opens the Comics tab with every comic", async () => {
        before = snapshot();
        await openComics();
        expect(await countLine()).toBe(ALL_COMICS);
    });

    it("the search narrows to the expected comics and ✕ brings all back", async () => {
        await showSearch();
        const width = await browser.execute((sel) => window.document.querySelector(sel).getBoundingClientRect().width, SEARCH);
        expect(width).toBeGreaterThanOrEqual(120);
        const f = failures();
        for (const [i, c] of CASES.entries()) {
            await search(c.query);
            await untilCount(c.ids.length, `${c.query}: count line ${c.ids.length}`);
            const ids = await shownIds();
            if (JSON.stringify(ids) !== JSON.stringify(c.ids)) f.fail(`${c.query}: ${ids.join(", ")}`);
            await sleep(200);
            await shot(STEP, `search-${i + 1}`);
        }
        f.check();
        await click(".hoard-search__clear");
        await untilCount(ALL_COMICS, "all comics back after ✕");
        expect(await browser.execute((sel) => window.document.querySelector(sel).value, SEARCH)).toBe("");
    });

    it("the filter popover hides the completed comic and clears again", async () => {
        await showActions();
        await click(".hoard-list__filters");
        await waitForSelector(PANEL);
        await assertInViewport(PANEL);
        await until("Status section", () => mark(`${PANEL} .hoard-filter-panel__section-header`, STATUS, "status-head", true));
        await click("[data-hoard-smoke='status-head']");
        await until("Completed row", () => mark(`${PANEL} .hoard-filter-panel__row`, COMPLETED, "row-completed", true));
        await click("[data-hoard-smoke='row-completed'] input");
        await click(`${PANEL} .hoard-filter-panel__apply`);
        await until("panel closed", async () => (await count(PANEL)) === 0);
        await untilCount(ALL_COMICS - 1, "comics without the completed one");
        expect(await shownIds()).not.toContain("Comics/Finished Saga");
        await shot(STEP, "filtered");
        await click(".hoard-list__clear-filters");
        await untilCount(ALL_COMICS, "all comics after clear");
    });

    it("By status holds every comic once and the headers add up", async () => {
        await showActions();
        await click(".hoard-list__customize");
        await waitForSelector(DIALOG);
        await until("By status row", () => markRow(BY_STATUS, "row-status"));
        await shot(STEP, "dialog");
        await click("[data-hoard-smoke='row-status'] .checkbox-container");
        await until("By status on", async () => (await shelves()).some((s) => s.id === "byStatus"));
        await closeModals();
        const f = failures();
        const grids = await gridIds();
        const bad = Object.entries(grids).filter(([header, ids]) => !header.endsWith(`(${ids.length})`));
        if (bad.length > 0) f.fail(`By status: headers do not match their grids: ${bad.map(([h, ids]) => `${h} drew ${ids.length}`).join(", ")}`);
        const all = Object.values(grids).flat();
        if (all.length !== ALL_COMICS || new Set(all).size !== ALL_COMICS) f.fail(`By status: ${all.length} cards, ${new Set(all).size} distinct`);
        f.check();
        await shot(STEP, "by-status");
    });

    it("a row of the list view opens the comic's detail", async () => {
        await switchView("list");
        await untilCount(ALL_COMICS);
        const row = await rowOf(OPEN);
        await shot(STEP, "list");
        await click(row);
        await waitForSelector(DETAIL);
        const title = await browser.execute(() => window.document.querySelector(".modal .hoard-detail__title")?.textContent.trim() ?? "");
        expect(title).toBe("Ember Road");
        await shot(STEP, "detail");
        await closeModals();
    });

    it("changed no note", () => {
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
