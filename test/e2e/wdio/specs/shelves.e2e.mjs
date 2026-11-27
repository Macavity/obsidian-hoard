// Port of test/e2e/steps/shelves.mjs: the card view shows the default shelves in order with their counts: the
// favourites (newest favourite first, the one without a date last), recently added, recently watched (Last Watched,
// else Date Finished), recently released and By type. The rows dialog switches By type off by switching By category on
// and moves a shelf up; the new layout is drawn at once and survives a reload of the plugin; every bucket grid in the
// shared scroller draws all its cards, also after a resize (desktop). Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { ALL_TITLES, countLine, gridIds, openLibrary, ownChanges, reloadPlugin, shelves, snapshot } from "../library.mjs";
import { assert, shot, sleep, until, variant } from "../support.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const STEP = "shelves";
const DIALOG = ".modal .hoard-shelf-customize";
const DEFAULT_ORDER = ["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", "byType"];
const MOVED_ORDER = ["favorites", "recentlyAdded", "recentlyReleased", "recentlyWatched", "byCategory"];
const STRIPS = {
    favorites: ["Movie/Favourite Film", "Series/Favourite Show"],
    recentlyAdded: [
        "Series/Two Seasons",
        "Movie/Unreadable Value",
        "Series/Almost Done",
        "Movie/Unseen",
        "Series/Severance",
        "Anime/Frieren",
        "Movie/Favourite Film",
        "Series/Favourite Show",
        "Anime/Rewatch Club",
        "Movie/Fresh Release",
    ],
    recentlyWatched: ["Anime/Rewatch Club", "Movie/Favourite Film", "Anime/Frieren", "Movie/Heat", "Movie/The Matrix", "Anime/Cowboy Bebop"],
    recentlyReleased: [
        "Movie/Fresh Release",
        "Anime/Frieren",
        "Series/Severance",
        "Series/Favourite Show",
        "Anime/Rewatch Club",
        "Movie/Favourite Film",
        "Movie/The Matrix",
        "Anime/Cowboy Bebop",
        "Movie/Heat",
        "Movie/Alien",
    ],
};
/** Bucket headers of By type and By category, in English and German. */
const TYPE_HEADERS = [
    ["Movie (10)", "Series (6)", "Anime (3)"],
    ["Film (10)", "Serie (6)", "Anime (3)"],
];
const CATEGORY_HEADERS = [
    ["Drama (2)", "Family (1)", "Favourites (1)", "Sci-Fi (1)", "Thriller (1)", "No category (15)"],
    ["Drama (2)", "Family (1)", "Favourites (1)", "Sci-Fi (1)", "Thriller (1)", "Keine Kategorie (15)"],
];
const LABELS = { recentlyReleased: ["Recently released", "Zuletzt erschienen"], byCategory: ["By category", "Nach Kategorie"] };

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shelfIds = async () => (await shelves()).map((s) => s.id);

/** Marks the dialog row named one of `labels` as `data-hoard-smoke=<name>`. */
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

/** By category in place of By type, Recently released before Recently watched, and every grid drawn in full. */
async function checkMoved(when) {
    const ids = await shelfIds();
    assert(same(ids, MOVED_ORDER), `${when}: shelves ${ids.join(", ")}`);
    const grids = await gridIds();
    const buckets = Object.keys(grids);
    assert(CATEGORY_HEADERS.some((h) => same(buckets, h)), `${when}: By category buckets ${buckets.join(", ")}`);
    // every bucket's grid draws all its cards while the shared scroller passes it
    const short = Object.entries(grids).filter(([header, list]) => !header.endsWith(`(${list.length})`));
    assert(short.length === 0, `${when}: grids short of cards: ${short.map(([h, l]) => `${h} drew ${l.length}`).join(", ")}`);
    assert(new Set(Object.values(grids).flat()).size === ALL_TITLES, `${when}: not every title in a bucket`);
}

/**
 * The inner size of Obsidian's window as [width, height]; with `size`, sets it first. WebDriver's window commands are
 * not available on Electron: the window is reached through Electron itself.
 */
const contentSize = (size) =>
    browser.executeObsidian((_, wanted) => {
        const win = window.require("@electron/remote").getCurrentWindow();
        if (wanted) win.setContentSize(...wanted);
        return win.getContentSize();
    }, size);

describe(STEP, () => {
    /** Every note before the spec: none may change. */
    let before;

    it("shows the default shelves in order with their counts", async () => {
        before = snapshot();
        await openLibrary();
        expect(await countLine()).toBe(ALL_TITLES);
        const list = await shelves();
        expect(list.map((s) => s.id)).toEqual(DEFAULT_ORDER);
        for (const [id, expected] of Object.entries(STRIPS)) {
            const shelf = list.find((s) => s.id === id);
            assert(same(shelf.strip, expected), `${id}: ${shelf.strip.join(", ")}`);
            assert(shelf.headers[0]?.endsWith(`(${expected.length})`), `${id} header ${shelf.headers[0]}`);
        }
        const types = list.find((s) => s.id === "byType")?.headers ?? [];
        expect(TYPE_HEADERS).toContainEqual(types);
        await shot(STEP, "default");
    });

    it("the rows dialog switches By category on (By type off) and moves Recently released up", async () => {
        await click(".hoard-watchlist__customize");
        await waitForSelector(DIALOG);
        await until("rows in the dialog", async () => (await markRow(LABELS.byCategory, "row-category")) && (await markRow(LABELS.recentlyReleased, "row-released")));
        await shot(STEP, "dialog");
        await click("[data-hoard-smoke='row-category'] .checkbox-container");
        await until("By category on, By type off", async () => {
            const ids = await shelfIds();
            return ids.includes("byCategory") && !ids.includes("byType");
        });
        // the dialog redraws its rows after each change: mark again
        await until("released row", () => markRow(LABELS.recentlyReleased, "row-released"));
        await click("[data-hoard-smoke='row-released'] .hoard-shelf-customize__move:first-child");
        await until("Recently released moved up", async () => same(await shelfIds(), MOVED_ORDER));
        await sleep(300);
        await shot(STEP, "dialog-changed");
        await closeModals();
        await checkMoved("after the dialog");
        await shot(STEP, "by-category");
    });

    it("keeps the new layout over a reload of the plugin", async () => {
        await reloadPlugin();
        await checkMoved("after a reload");
    });

    // a no-op on the phone; this.skip() would leave a "failed" screenshot through afterTest in wdio.conf.mjs
    it("desktop: the grids measure again after a resize and still draw every card", async () => {
        if (variant() !== "desktop") return;
        const size = await contentSize();
        try {
            await contentSize([900, 700]);
            await until("viewport 900px wide", async () => (await browser.execute(() => window.innerWidth)) === 900);
            await sleep(800);
            await checkMoved("at 900px");
            await shot(STEP, "narrow");
        } finally {
            await contentSize(size);
            await sleep(800);
        }
        await checkMoved("after the resize");
    });

    it("touches no note", () => {
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
