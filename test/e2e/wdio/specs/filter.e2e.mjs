// Port of test/e2e/steps/filter.mjs: the filter popover works on a draft. Unticking Completed changes nothing before
// Apply; Apply hides the five completed titles and shows the dot and "✕ clear". The draft saved as preset brings the
// "Saved filter" button, which applies it again after a clear and is highlighted while the filters equal it; Delete
// removes it. At phone width the popover stays inside the window. Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { mark } from "../entries.mjs";
import { ALL_TITLES, assertInViewport, countLine, openLibrary, ownChanges, showActions, snapshot, untilCount } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, count, waitForSelector } from "../ui.mjs";

const STEP = "filter";
const PANEL = ".hoard-filter-panel";
const COMPLETED = ["Completed", "Abgeschlossen"];
const STATUS = ["Status"];
const SAVE = ["Save", "Speichern"];
const DELETE = ["Delete", "Löschen"];
const WITHOUT_COMPLETED = ALL_TITLES - 5;

async function openFilterPanel() {
    await showActions();
    await click(".hoard-watchlist__filters");
    await waitForSelector(PANEL);
    await assertInViewport(PANEL);
}

async function clickByText(selector, labels, name, partial = false) {
    await until(`${labels[0]} in ${selector}`, () => mark(selector, labels, name, partial));
    await click(`[data-hoard-smoke='${name}']`);
}

const ticked = () => browser.execute(() => window.document.querySelector("[data-hoard-smoke='row-completed'] input").checked);

describe(STEP, () => {
    /** Every note before the spec: none may change. */
    let before;

    it("unticking Completed is a draft until Apply", async () => {
        before = snapshot();
        await openLibrary();
        await openFilterPanel();
        await clickByText(`${PANEL} .hoard-filter-panel__section-header`, STATUS, "status-head", true);
        await until("Completed row", () => mark(`${PANEL} .hoard-filter-panel__row`, COMPLETED, "row-completed", true));
        await click("[data-hoard-smoke='row-completed'] input");
        expect(await ticked()).toBe(false);
        // a draft: nothing applies before Apply
        await sleep(300);
        expect(await countLine()).toBe(ALL_TITLES);
        await shot(STEP, "draft");
        await click(`${PANEL} .hoard-filter-panel__apply`);
        await until("panel closed", async () => (await count(PANEL)) === 0);
        await untilCount(WITHOUT_COMPLETED);
        await waitForSelector(".hoard-watchlist__filter-dot");
        await waitForSelector(".hoard-watchlist__clear-filters");
        await shot(STEP, "applied");
    });

    it("saves the draft as preset; the saved filter applies it again after a clear", async () => {
        await openFilterPanel();
        await clickByText(`${PANEL} .hoard-filter-panel__top button`, SAVE, "save-preset");
        await until("panel closed after Save", async () => (await count(PANEL)) === 0);
        await waitForSelector(".hoard-watchlist__saved-filter.is-active");

        await click(".hoard-watchlist__clear-filters");
        await untilCount(ALL_TITLES, "all titles after clear");
        expect(await count(".hoard-watchlist__filter-dot")).toBe(0);
        expect(await count(".hoard-watchlist__saved-filter.is-active")).toBe(0);

        await click(".hoard-watchlist__saved-filter");
        await untilCount(WITHOUT_COMPLETED, "preset applied");
        await waitForSelector(".hoard-watchlist__saved-filter.is-active");
        await shot(STEP, "preset");
    });

    it("Delete removes the preset", async () => {
        await openFilterPanel();
        await clickByText(`${PANEL} .hoard-filter-panel__top button`, DELETE, "delete-preset");
        await until("saved filter gone", async () => (await count(".hoard-watchlist__saved-filter")) === 0);
        await click(".hoard-watchlist__clear-filters");
        await untilCount(ALL_TITLES, "all titles at the end");
    });

    it("touches no note", () => {
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
