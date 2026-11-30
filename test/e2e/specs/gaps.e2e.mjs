// Step "gaps": Breaking Bad has an IMDb id and no seasons, so the Watchlist tab's count line shows the warning icon with
// a number; a click opens the missing-data dialog with its row. "No Page Total" has an Open Library work id and no page
// total, so the Books tab shows the same icon and dialog. Nothing is fetched, so no note changes (but those the sources fill by themselves).
import { expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { count, texts } from "../entries.mjs";
import { ALL_TITLES, openBooks, openLibrary, ownChanges, snapshot, untilCount } from "../library.mjs";
import { closeModals, click, waitForSelector } from "../ui.mjs";
import { shot, until } from "../support.mjs";

const STEP = "gaps";
const ICON = ".hoard-missing-icons__btn--fillable";
const ROW = ".hoard-gaps__row";

describe(STEP, () => {
    it("the count line shows the warning icon with a number", async () => {
        await openLibrary();
        await untilCount(ALL_TITLES);
        await waitForSelector(ICON);
        expect((await texts(`${ICON} .hoard-missing-icons__count`))[0]).toMatch(/^[1-9]\d*$/);
        await shot(STEP, "icons");
    });

    it("a click opens the dialog with the series without seasons; closing it changes no note of its own", async () => {
        const before = snapshot();
        await click(ICON);
        await waitForSelector(".hoard-gaps");
        await until("row of Breaking Bad", async () => (await texts(`${ROW} .hoard-gaps__title`)).includes("Breaking Bad"));
        expect(await texts(`${ROW}`)).toEqual(expect.arrayContaining([expect.stringContaining("Breaking Bad")]));
        await shot(STEP, "modal");
        await closeModals();
        expect(await count(".modal-container")).toBe(0);
        expect(ownChanges(before, snapshot())).toEqual([]);
    });

    it("the Books tab shows the icon too; its dialog lists the book without a page total", async () => {
        const before = snapshot();
        await openBooks();
        await waitForSelector(ICON);
        expect((await texts(`${ICON} .hoard-missing-icons__count`))[0]).toMatch(/^[1-9]\d*$/);
        await click(ICON);
        await waitForSelector(".hoard-gaps");
        await until("row of No Page Total", async () => (await texts(`${ROW} .hoard-gaps__title`)).includes("No Page Total"));
        await shot(STEP, "books-modal");
        await closeModals();
        expect(await count(".modal-container")).toBe(0);
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
