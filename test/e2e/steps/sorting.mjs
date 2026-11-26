// Step "sorting": in the list view, the sort popover sets "Sort by Rating" (descending by default) and "Then by Title"
// (ascending by default); each pick closes the popover. The rows then run from the best rating down, unrated titles
// last, ties by title. At phone width the popover stays inside the window. Nothing of it touches a note.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { count, sleep, texts, until } from "../entries.mjs";
import { assertInViewport, ownChanges, openLibrary, pickOption, resetListState, rowIds, showActions, snapshot, switchView } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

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

async function pick(ctx, row, key) {
    await showActions(ctx);
    await click(".hoard-watchlist__sort");
    await waitForSelector(POPOVER);
    assertInViewport(POPOVER);
    if (row === 0) ctx.shot("popover");
    pickOption(`${POPOVER} .hoard-sort-popover__row:nth-child(${row + 1}) select`, key);
    await until("popover closed after the pick", () => count(POPOVER) === 0);
    await sleep(300);
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        await switchView(ctx, "list");
        await pick(ctx, 0, "rating");
        await pick(ctx, 1, "title");
        await showActions(ctx);
        await click(".hoard-watchlist__sort");
        await waitForSelector(POPOVER);
        const shown = texts(`${POPOVER} .hoard-sort-popover__row button`);
        assert(JSON.stringify(shown) === JSON.stringify(["↓", "↑"]), `default directions: rating down, title up (${shown.join(" ")})`);
        ctx.shot("sorted-popover");
        // a mousedown outside closes it (at phone width the popover covers the view's top, so it is fired on the body)
        evalJs("(document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })), 'ok')");
        await until("popover closed", () => count(POPOVER) === 0);
        const ids = await rowIds();
        if (JSON.stringify(ids) !== JSON.stringify(EXPECTED)) ctx.fail(`rows ${ids.join(", ")}`);
        ctx.shot("sorted");
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const sortingStep = { name: "sorting", run };
