// Port of test/e2e/steps/creditClick.mjs: a director's name in the detail view (Alien's director override) closes the
// detail view and puts `director:"Name"` in the search box; the view then shows that one title. ✕ in the search box
// brings all back. Nothing of it touches a note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { clickMarked, DETAIL, gone, mark } from "../entries.mjs";
import { ALL_TITLES, gridCard, openLibrary, ownChanges, SEARCH, showSearch, snapshot, untilCount } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "creditClick";
const ID = "Movie/Alien";
const NAME = "Hand Written Director";
const CREDIT = `${DETAIL} .hoard-credits__name-text`;

describe("creditClick", () => {
    it("a director credit searches for that director; ✕ brings all titles back; no note changes", async () => {
        const before = snapshot();
        await openLibrary();
        await click(await gridCard(ID));
        await waitForSelector(DETAIL);
        await until("director credit", () => mark(CREDIT, [NAME], "credit"));
        await shot(STEP, "detail");
        await clickMarked("director credit", () => mark(CREDIT, [NAME], "credit"), "[data-hoard-smoke='credit']");
        await until("detail closed", () => gone(DETAIL));
        await showSearch();
        const query = await browser.execute((sel) => window.document.querySelector(sel).value, SEARCH);
        expect(query).toBe(`director:"${NAME}"`);
        await untilCount(1, "one title for the director");
        await sleep(300);
        await shot(STEP, "searched");
        await click(".hoard-search__clear");
        await untilCount(ALL_TITLES, "all titles after ✕");
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
