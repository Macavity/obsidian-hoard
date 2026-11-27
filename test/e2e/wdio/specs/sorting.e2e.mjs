// Port of test/e2e/steps/sorting.mjs: in the list view, the sort popover sets "Sort by Rating" (descending by default)
// and "Then by Title" (ascending by default); each pick closes the popover. The rows then run from the best rating down,
// unrated titles last, ties by title. At phone width the popover stays inside the window. Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { assertInViewport, openLibrary, ownChanges, pickOption, rowIds, showActions, snapshot, switchView } from "../library.mjs";
import { count, texts } from "../entries.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "sorting";
const POPOVER = ".hoard-sort-popover";
const EXPECTED = [
    "Anime/Cowboy Bebop",
    "Anime/Frieren",
    "Series/Severance",
    "Movie/The Matrix",
    "Movie/Favourite Film",
    "Movie/Heat",
    "Series/Favourite Show",
    "Movie/Alien",
    "Series/Almost Done",
    "Series/Breaking Bad",
    "Movie/Broken Favourite",
    "Movie/Broken Sources",
    "Movie/Fresh Release",
    "Movie/Home Video",
    "Series/Minimal Entry",
    "Anime/Rewatch Club",
    "Series/Two Seasons",
    "Movie/Unreadable Value",
    "Movie/Unseen",
];

/** Opens the sort popover, sets the select of row `row` to `key` and waits for the popover to close. */
async function pick(row, key) {
    await showActions();
    await click(".hoard-watchlist__sort");
    await waitForSelector(POPOVER);
    await assertInViewport(POPOVER);
    if (row === 0) await shot(STEP, "popover");
    await pickOption(`${POPOVER} .hoard-sort-popover__row:nth-child(${row + 1}) select`, key);
    await until("popover closed after the pick", async () => (await count(POPOVER)) === 0);
    await sleep(300);
}

describe(STEP, () => {
    let before;

    it("picks Sort by Rating and Then by Title", async () => {
        before = snapshot();
        await openLibrary();
        await switchView("list");
        await pick(0, "rating");
        await pick(1, "title");
    });

    it("shows the default directions and closes on an outside mousedown", async () => {
        await showActions();
        await click(".hoard-watchlist__sort");
        await waitForSelector(POPOVER);
        expect(await texts(`${POPOVER} .hoard-sort-popover__row button`)).toEqual(["↓", "↑"]);
        await shot(STEP, "sorted-popover");
        // a mousedown outside closes it (at phone width the popover covers the view's top, so it is fired on the body)
        await browser.execute(() => window.document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
        await until("popover closed", async () => (await count(POPOVER)) === 0);
    });

    it("orders the rows by rating, then title, and touches no note", async () => {
        expect(await rowIds()).toEqual(EXPECTED);
        await shot(STEP, "sorted");
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
