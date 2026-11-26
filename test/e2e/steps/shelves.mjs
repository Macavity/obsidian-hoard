// Step "shelves": the card view shows the default shelves in order with their counts: the favourites (newest favourite
// first, the one without a date last), recently added, recently watched (Last Watched, else Date Finished), recently
// released and By type. The rows dialog switches By type off by switching By category on and moves a shelf up; the
// new layout is drawn at once and survives a reload of the plugin; every bucket grid in the shared scroller draws all
// its cards, also after a resize (desktop). Nothing of it touches a note.
import { assert, evalJs, obs } from "../../../scripts/lib/cli.mjs";
import { sleep, until } from "../entries.mjs";
import { ALL_TITLES, ownChanges, countLine, gridIds, openLibrary, reloadPlugin, resetListState, shelves, snapshot } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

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

/** Marks the dialog row named one of `labels` as `data-hoard-smoke=<name>`. */
function markRow(labels, name) {
    return evalJs(`(() => {
    const row = [...document.querySelectorAll('${DIALOG} .hoard-shelf-customize__row')].find((r) => ${JSON.stringify(labels)}.includes(r.querySelector('.hoard-shelf-customize__name').textContent.trim()));
    if (!row) return 'false';
    row.setAttribute('data-hoard-smoke', '${name}');
    return 'true';
})()`) === "true";
}

function checkDefault(ctx) {
    const list = shelves();
    const ids = list.map((s) => s.id);
    if (!same(ids, DEFAULT_ORDER)) ctx.fail(`shelves ${ids.join(", ")}`);
    for (const [id, expected] of Object.entries(STRIPS)) {
        const shelf = list.find((s) => s.id === id);
        if (!shelf) continue;
        if (!same(shelf.strip, expected)) ctx.fail(`${id}: ${shelf.strip.join(", ")}`);
        if (!shelf.headers[0]?.endsWith(`(${expected.length})`)) ctx.fail(`${id} header ${shelf.headers[0]}`);
    }
    const types = list.find((s) => s.id === "byType")?.headers ?? [];
    if (!TYPE_HEADERS.some((h) => same(types, h))) ctx.fail(`By type headers ${types.join(", ")}`);
}

async function customize(ctx) {
    await click(".hoard-watchlist__customize");
    await waitForSelector(DIALOG);
    await until("rows in the dialog", () => markRow(LABELS.byCategory, "row-category") && markRow(LABELS.recentlyReleased, "row-released"));
    ctx.shot("dialog");
    await click("[data-hoard-smoke='row-category'] .checkbox-container");
    await until("By category on, By type off", () => {
        const ids = shelves().map((s) => s.id);
        return ids.includes("byCategory") && !ids.includes("byType");
    });
    // the dialog redraws its rows after each change: mark again
    await until("released row", () => markRow(LABELS.recentlyReleased, "row-released"));
    await click("[data-hoard-smoke='row-released'] .hoard-shelf-customize__move:first-child");
    await until("Recently released moved up", () => same(shelves().map((s) => s.id), MOVED_ORDER));
    await sleep(300);
    ctx.shot("dialog-changed");
    await closeModals();
}

async function checkMoved(ctx, when) {
    const ids = shelves().map((s) => s.id);
    if (!same(ids, MOVED_ORDER)) ctx.fail(`${when}: shelves ${ids.join(", ")}`);
    const grids = await gridIds();
    const buckets = Object.keys(grids);
    if (!CATEGORY_HEADERS.some((h) => same(buckets, h))) ctx.fail(`${when}: By category buckets ${buckets.join(", ")}`);
    // every bucket's grid draws all its cards while the shared scroller passes it
    const drawn = Object.entries(grids).filter(([header, list]) => !header.endsWith(`(${list.length})`));
    if (drawn.length > 0) ctx.fail(`${when}: grids short of cards: ${drawn.map(([h, l]) => `${h} drew ${l.length}`).join(", ")}`);
    if (new Set(Object.values(grids).flat()).size !== ALL_TITLES) ctx.fail(`${when}: not every title in a bucket`);
}

/** Desktop: the window narrowed and widened again; the grids measure again and still draw every card. */
async function checkResize(ctx) {
    if (ctx.variant !== "desktop") return;
    const cdp = (method, params) => obs("dev:cdp", { method, params: JSON.stringify(params) });
    try {
        cdp("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
        await sleep(800);
        await checkMoved(ctx, "at 900px");
        ctx.shot("narrow");
    } finally {
        cdp("Emulation.clearDeviceMetricsOverride", {});
        await sleep(800);
    }
    await checkMoved(ctx, "after the resize");
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        assert(countLine() === ALL_TITLES, `count line ${countLine()}`);
        checkDefault(ctx);
        ctx.shot("default");
        await customize(ctx);
        await checkMoved(ctx, "after the dialog");
        ctx.shot("by-category");
        await reloadPlugin();
        await checkMoved(ctx, "after a reload");
        await checkResize(ctx);
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const shelvesStep = { name: "shelves", run };
