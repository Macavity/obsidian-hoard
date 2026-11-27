// Port of test/e2e/steps/search.mjs: the search box narrows the card view; shelves without a hit drop out. A field with
// a phrase (`cast:"…"` against the note's cast override), a number range (`year:>2015`) and an exclusion (`-word`) each
// leave exactly the expected titles; ✕ brings all back. The "?" opens the search tips. Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { ALL_TITLES, countLine, gridIds, openLibrary, ownChanges, search, SEARCH, shelves, showSearch, snapshot, untilCount } from "../library.mjs";
import { assert, failures, shot, sleep, until } from "../support.mjs";
import { click, closeModals, count, waitForSelector } from "../ui.mjs";

const STEP = "search";
const HELP = ".modal .hoard-search-help";
const CASES = [
    { query: 'cast:"Ada Lovelace"', ids: ["Movie/Favourite Film"] },
    { query: "year:>2015", ids: ["Anime/Frieren", "Anime/Rewatch Club", "Movie/Favourite Film", "Movie/Fresh Release", "Series/Favourite Show", "Series/Severance"] },
    { query: "-favourite", without: ["Movie/Broken Favourite", "Movie/Favourite Film", "Series/Favourite Show"] },
];

const searchValue = () => browser.execute((sel) => window.document.querySelector(sel).value, SEARCH);

/** Every id shown in a grid or strip. */
async function shownIds() {
    const fromGrids = Object.values(await gridIds()).flat();
    const fromStrips = (await shelves()).flatMap((s) => s.strip);
    return [...new Set([...fromGrids, ...fromStrips])].sort();
}

async function check(c) {
    const f = failures();
    await search(c.query);
    if (c.ids) {
        await untilCount(c.ids.length, `${c.query}: count line ${c.ids.length}`);
        const ids = await shownIds();
        if (JSON.stringify(ids) !== JSON.stringify(c.ids)) f.fail(`${c.query}: ${ids.join(", ")}`);
    } else {
        await untilCount(ALL_TITLES - c.without.length, `${c.query}: count line ${ALL_TITLES - c.without.length}`);
        const ids = await shownIds();
        const left = c.without.filter((id) => ids.includes(id));
        if (left.length > 0) f.fail(`${c.query} still shows ${left.join(", ")}`);
    }
    // shelves without a hit drop out: none is left empty
    const empty = (await shelves()).filter((s) => s.strip.length === 0 && s.headers.some((h) => h.endsWith("(0)")));
    if (empty.length > 0) f.fail(`${c.query}: empty shelves shown: ${empty.map((s) => s.id).join(", ")}`);
    await sleep(200);
    return f;
}

describe(STEP, () => {
    /** Every note before the spec: none may change. */
    let before;

    it("the search box keeps room for a query", async () => {
        before = snapshot();
        await openLibrary();
        await showSearch();
        const width = await browser.execute((sel) => window.document.querySelector(sel).getBoundingClientRect().width, SEARCH);
        expect(width).toBeGreaterThanOrEqual(120);
    });

    for (const [i, c] of CASES.entries()) {
        it(`${c.query} leaves the expected titles`, async () => {
            const f = await check(c);
            await shot(STEP, `search-${i + 1}`);
            f.check();
        });
    }

    it("✕ brings all titles back", async () => {
        await click(".hoard-search__clear");
        await untilCount(ALL_TITLES, "all titles back after ✕");
        expect(await searchValue()).toBe("");
    });

    it("the tips open with seven examples and field chips", async () => {
        await click(".hoard-search__help");
        await waitForSelector(HELP);
        await until("seven examples", async () => (await count(`${HELP} .hoard-search-help__row`)) === 7);
        assert((await count(`${HELP} .hoard-search-help__chip`)) >= 6, "field chips in the search tips");
        await sleep(300);
        await shot(STEP, "help");
        await closeModals();
        expect(await countLine()).toBe(ALL_TITLES);
    });

    it("touches no note", () => {
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
