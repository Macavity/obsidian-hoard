// Step "comicsSearch": the Comics tab narrows with the search box (a field with a phrase, `author:`, and a number range,
// `chapters:>29`, each leave exactly the expected comics; ✕ brings all back). The filter popover hides the one completed
// comic and clears again. The rows dialog switches "By status" on: the buckets hold every comic once and their headers
// add up. The list view shows the comic's row, and a row click opens its detail view. Nothing of it touches a note.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, count, mark, sleep, until } from "../entries.mjs";
import { ALL_COMICS, assertInViewport, countLine, gridIds, openComics, ownChanges, resetListState, rowOf, search, SEARCH, shelves, showActions, showSearch, snapshot, switchView, untilCount } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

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

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Every id shown in a grid or strip. */
async function shownIds() {
    const fromGrids = Object.values(await gridIds()).flat();
    const fromStrips = shelves().flatMap((s) => s.strip);
    return [...new Set([...fromGrids, ...fromStrips])].sort();
}

async function searches(ctx) {
    await showSearch(ctx);
    const width = Number(evalJs(`String(document.querySelector(${JSON.stringify(SEARCH)}).getBoundingClientRect().width)`));
    if (width < 120) ctx.fail(`search input only ${width}px wide`);
    for (const [i, c] of CASES.entries()) {
        await search(c.query);
        await untilCount(c.ids.length, `${c.query}: count line ${c.ids.length}`);
        const ids = await shownIds();
        if (!same(ids, c.ids)) ctx.fail(`${c.query}: ${ids.join(", ")}`);
        await sleep(200);
        ctx.shot(`search-${i + 1}`);
    }
    await click(".hoard-search__clear");
    await untilCount(ALL_COMICS, "all comics back after ✕");
    assert(evalJs(`document.querySelector(${JSON.stringify(SEARCH)}).value`) === "", "search box empty after ✕");
}

async function statusFilter(ctx) {
    await showActions(ctx);
    await click(".hoard-list__filters");
    await waitForSelector(PANEL);
    assertInViewport(PANEL);
    await until("Status section", () => mark(`${PANEL} .hoard-filter-panel__section-header`, STATUS, "status-head", true));
    await click("[data-hoard-smoke='status-head']");
    await until("Completed row", () => mark(`${PANEL} .hoard-filter-panel__row`, COMPLETED, "row-completed", true));
    await click("[data-hoard-smoke='row-completed'] input");
    await click(`${PANEL} .hoard-filter-panel__apply`);
    await until("panel closed", () => count(PANEL) === 0);
    await untilCount(ALL_COMICS - 1, "comics without the completed one");
    const ids = await shownIds();
    assert(!ids.includes("Comics/Finished Saga"), "the completed comic is hidden");
    ctx.shot("filtered");
    await click(".hoard-list__clear-filters");
    await untilCount(ALL_COMICS, "all comics after clear");
}

/** Marks the dialog row named one of `labels`. */
const markRow = (labels, name) =>
    evalJs(`(() => {
    const row = [...document.querySelectorAll('${DIALOG} .hoard-shelf-customize__row')].find((r) => ${JSON.stringify(labels)}.includes(r.querySelector('.hoard-shelf-customize__name').textContent.trim()));
    if (!row) return 'false';
    row.setAttribute('data-hoard-smoke', '${name}');
    return 'true';
})()`) === "true";

async function byStatus(ctx) {
    await showActions(ctx);
    await click(".hoard-list__customize");
    await waitForSelector(DIALOG);
    await until("By status row", () => markRow(BY_STATUS, "row-status"));
    ctx.shot("dialog");
    await click("[data-hoard-smoke='row-status'] .checkbox-container");
    await until("By status on", () => shelves().some((s) => s.id === "byStatus"));
    await closeModals();
    const grids = await gridIds();
    const sizes = Object.entries(grids).map(([header, ids]) => ({ header, n: ids.length }));
    const bad = sizes.filter((s) => !s.header.endsWith(`(${s.n})`));
    if (bad.length > 0) ctx.fail(`By status: headers do not match their grids: ${bad.map((s) => `${s.header} drew ${s.n}`).join(", ")}`);
    const all = Object.values(grids).flat();
    if (all.length !== ALL_COMICS || new Set(all).size !== ALL_COMICS) ctx.fail(`By status: ${all.length} cards, ${new Set(all).size} distinct`);
    ctx.shot("by-status");
}

async function listRow(ctx) {
    await switchView(ctx, "list");
    await untilCount(ALL_COMICS);
    const row = await rowOf(OPEN);
    ctx.shot("list");
    await click(row);
    await waitForSelector(DETAIL);
    const title = evalJs("document.querySelector('.modal .hoard-detail__title')?.textContent.trim() ?? ''");
    assert(title === "Ember Road", `the row opens the detail of ${OPEN} (${title})`);
    ctx.shot("detail");
    await closeModals();
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openComics();
        assert(countLine() === ALL_COMICS, `count line ${countLine()}`);
        await searches(ctx);
        await statusFilter(ctx);
        await byStatus(ctx);
        await listRow(ctx);
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const comicsSearchStep = { name: "comicsSearch", run };
