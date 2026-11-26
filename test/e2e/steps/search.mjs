// Step "search": the search box narrows the card view; shelves without a hit drop out. A field with a phrase
// (`cast:"…"` against the note's cast override), a number range (`year:>2015`) and an exclusion (`-word`) each leave
// exactly the expected titles; ✕ brings all back. The "?" opens the search tips. Nothing of it touches a note.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { count, sleep, until } from "../entries.mjs";
import { ALL_TITLES, ownChanges, countLine, gridIds, openLibrary, resetListState, search, SEARCH, shelves, showSearch, snapshot, untilCount } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const HELP = ".modal .hoard-search-help";
const CASES = [
    { query: 'cast:"Ada Lovelace"', ids: ["Movie/Favourite Film"] },
    { query: "year:>2015", ids: ["Anime/Frieren", "Anime/Rewatch Club", "Movie/Favourite Film", "Movie/Fresh Release", "Series/Favourite Show", "Series/Severance"] },
    { query: "-favourite", without: ["Movie/Broken Favourite", "Movie/Favourite Film", "Series/Favourite Show"] },
];

/** Every id shown in a grid or strip. */
async function shownIds() {
    const fromGrids = Object.values(await gridIds()).flat();
    const fromStrips = shelves().flatMap((s) => s.strip);
    return [...new Set([...fromGrids, ...fromStrips])].sort();
}

async function check(ctx, c) {
    await search(c.query);
    if (c.ids) {
        await untilCount(c.ids.length, `${c.query}: count line ${c.ids.length}`);
        const ids = await shownIds();
        if (JSON.stringify(ids) !== JSON.stringify(c.ids)) ctx.fail(`${c.query}: ${ids.join(", ")}`);
    } else {
        await untilCount(ALL_TITLES - c.without.length, `${c.query}: count line ${ALL_TITLES - c.without.length}`);
        const ids = await shownIds();
        const left = c.without.filter((id) => ids.includes(id));
        if (left.length > 0) ctx.fail(`${c.query} still shows ${left.join(", ")}`);
    }
    // shelves without a hit drop out: none is left empty
    const empty = shelves().filter((s) => s.strip.length === 0 && s.headers.some((h) => h.endsWith("(0)")));
    if (empty.length > 0) ctx.fail(`${c.query}: empty shelves shown: ${empty.map((s) => s.id).join(", ")}`);
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        await showSearch(ctx);
        // the search box keeps room for a query however many actions share its row
        const width = Number(evalJs(`String(document.querySelector(${JSON.stringify(SEARCH)}).getBoundingClientRect().width)`));
        if (width < 120) ctx.fail(`search input only ${width}px wide`);
        for (const [i, c] of CASES.entries()) {
            await check(ctx, c);
            await sleep(200);
            ctx.shot(`search-${i + 1}`);
        }
        await click(".hoard-search__clear");
        await untilCount(ALL_TITLES, "all titles back after ✕");
        assert(evalJs(`document.querySelector(${JSON.stringify(SEARCH)}).value`) === "", "search box empty after ✕");

        await click(".hoard-search__help");
        await waitForSelector(HELP);
        await until("seven examples", () => count(`${HELP} .hoard-search-help__row`) === 7);
        assert(count(`${HELP} .hoard-search-help__chip`) >= 6, "field chips in the search tips");
        await sleep(300);
        ctx.shot("help");
        await closeModals();
        assert(countLine() === ALL_TITLES, "count line unchanged by the tips");
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const searchStep = { name: "search", run };
