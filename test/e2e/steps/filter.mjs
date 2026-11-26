// Step "filter": the filter popover works on a draft. Unticking Completed changes nothing before Apply; Apply hides
// the five completed titles and shows the dot and "✕ clear". The draft saved as preset brings the "Saved filter"
// button, which applies it again after a clear and is highlighted while the filters equal it; Delete removes it. At
// phone width the popover stays inside the window. Nothing of it touches a note.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { count, mark, sleep, until } from "../entries.mjs";
import { ALL_TITLES, assertInViewport, ownChanges, countLine, openLibrary, resetListState, showActions, snapshot, untilCount } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const PANEL = ".hoard-filter-panel";
const COMPLETED = ["Completed", "Abgeschlossen"];
const STATUS = ["Status"];
const SAVE = ["Save", "Speichern"];
const DELETE = ["Delete", "Löschen"];
const WITHOUT_COMPLETED = ALL_TITLES - 5;

async function openPanel(ctx) {
    await showActions(ctx);
    await click(".hoard-watchlist__filters");
    await waitForSelector(PANEL);
    assertInViewport(PANEL);
}

async function clickByText(selector, labels, name, partial = false) {
    await until(`${labels[0]} in ${selector}`, () => mark(selector, labels, name, partial));
    await click(`[data-hoard-smoke='${name}']`);
}

async function untickCompleted(ctx) {
    await openPanel(ctx);
    await clickByText(`${PANEL} .hoard-filter-panel__section-header`, STATUS, "status-head", true);
    await until("Completed row", () => mark(`${PANEL} .hoard-filter-panel__row`, COMPLETED, "row-completed", true));
    await click("[data-hoard-smoke='row-completed'] input");
    assert(evalJs("String(document.querySelector(\"[data-hoard-smoke='row-completed'] input\").checked)") === "false", "Completed unticked in the draft");
    // a draft: nothing applies before Apply
    await sleep(300);
    assert(countLine() === ALL_TITLES, "the draft changed the view before Apply");
    ctx.shot("draft");
    await click(`${PANEL} .hoard-filter-panel__apply`);
    await until("panel closed", () => count(PANEL) === 0);
    await untilCount(WITHOUT_COMPLETED);
    await waitForSelector(".hoard-watchlist__filter-dot");
    await waitForSelector(".hoard-watchlist__clear-filters");
    ctx.shot("applied");
}

async function preset(ctx) {
    await openPanel(ctx);
    await clickByText(`${PANEL} .hoard-filter-panel__top button`, SAVE, "save-preset");
    await until("panel closed after Save", () => count(PANEL) === 0);
    await waitForSelector(".hoard-watchlist__saved-filter.is-active");

    await click(".hoard-watchlist__clear-filters");
    await untilCount(ALL_TITLES, "all titles after clear");
    assert(count(".hoard-watchlist__filter-dot") === 0, "no dot without a filter");
    assert(count(".hoard-watchlist__saved-filter.is-active") === 0, "saved filter not highlighted after clear");

    await click(".hoard-watchlist__saved-filter");
    await untilCount(WITHOUT_COMPLETED, "preset applied");
    await waitForSelector(".hoard-watchlist__saved-filter.is-active");
    ctx.shot("preset");

    await openPanel(ctx);
    await clickByText(`${PANEL} .hoard-filter-panel__top button`, DELETE, "delete-preset");
    await until("saved filter gone", () => count(".hoard-watchlist__saved-filter") === 0);
    await click(".hoard-watchlist__clear-filters");
    await untilCount(ALL_TITLES, "all titles at the end");
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        await untickCompleted(ctx);
        await preset(ctx);
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const filterStep = { name: "filter", run };
