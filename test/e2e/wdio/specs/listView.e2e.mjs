// Port of test/e2e/steps/listView.mjs: the view button switches to the list. Desktop shows the columns Title, Priority,
// Started, Rating and Status, the phone only Title and Status. The table draws only the rows in view: scrolled through,
// it holds every title once. A title released three days ago (the spec sets the date) carries "Recently arrived". A row
// click opens the detail view of that title. Only the date the spec set differs on disk.
// Desktop sets a wide window first: the five columns need a table wider than the narrow breakpoint (556px), and the
// window may be narrower than that.
import { browser, expect } from "@wdio/globals";
import { after, describe, it } from "mocha";
import { DETAIL, readNote } from "../entries.mjs";
import { ALL_TITLES, daysAgo, openLibrary, ownChanges, rowIds, shownColumns, snapshot, switchView, TABLE, untilCount, writeNote } from "../library.mjs";
import { assert, shot, sleep, until, variant } from "../support.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const STEP = "listView";
const FRESH = "Movie/Fresh Release";
const NARROW_TABLE = 556;
const WIDE = [1400, 800];
const COLUMNS = {
    desktop: [
        ["Title", "Priority", "Started", "Rating", "Status"],
        ["Titel", "Priorität", "Begonnen", "Bewertung", "Status"],
    ],
    phone: [
        ["Title", "Status"],
        ["Titel", "Status"],
    ],
};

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

/** Scrolls the table until the row of `id` is drawn; returns its selector. */
async function rowOf(id) {
    const row = `${TABLE} .hoard-row[data-row-id='${id}']`;
    await until(`row ${id}`, () =>
        browser.execute(
            (table, sel) => {
                const t = window.document.querySelector(table);
                if (t.querySelector(sel)) return true;
                t.scrollTop = t.scrollTop + t.clientHeight >= t.scrollHeight - 1 ? 0 : t.scrollTop + t.clientHeight / 2;
                t.dispatchEvent(new Event("scroll"));
                return !!t.querySelector(sel);
            },
            TABLE,
            row,
        ),
    );
    return row;
}

describe(STEP, () => {
    let before;
    let size;

    after(async () => {
        if (variant() === "desktop" && size) await contentSize(size);
    });

    it("sets the release date of a title to three days ago", async () => {
        before = snapshot();
        await writeNote(FRESH, readNote(FRESH).text.replace(/^Release Date: .*$/m, `Release Date: ${daysAgo(3)}`));
        const changed = ownChanges(before, snapshot());
        assert(JSON.stringify(changed) === JSON.stringify([FRESH]), `only ${FRESH} changed by the spec (${changed.join(", ")})`);
    });

    it("switches to the list with the columns of the device and every title once", async () => {
        if (variant() === "desktop") {
            size = await contentSize();
            await contentSize(WIDE);
            await until("window wide", async () => (await browser.execute(() => window.innerWidth)) >= WIDE[0] - 20);
        }
        await openLibrary();
        await switchView("list");
        await untilCount(ALL_TITLES);
        await sleep(300);
        if (variant() === "desktop") {
            const width = await browser.execute((sel) => window.document.querySelector(sel).getBoundingClientRect().width, `${TABLE} .hoard-row-table`);
            assert(width > NARROW_TABLE, `table ${width}px wide, not above the narrow breakpoint ${NARROW_TABLE}px`);
        }
        await shot(STEP, "list");
        expect(COLUMNS[variant()]).toContainEqual(await shownColumns());

        const ids = await rowIds();
        expect(ids.length).toBe(ALL_TITLES);
        expect(new Set(ids).size).toBe(ALL_TITLES);
    });

    it("marks the recently released title as recently arrived", async () => {
        const row = await rowOf(FRESH);
        const arrived = await browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", `${row} .hoard-watchlist__row-arrived`);
        expect(arrived).toMatch(/Recently arrived|Gerade erschienen/);
        await shot(STEP, "arrived");
    });

    it("opens the detail view on a row click and touches no other note", async () => {
        await click(await rowOf(FRESH));
        await waitForSelector(DETAIL);
        const title = await browser.execute(() => window.document.querySelector(".modal .hoard-detail__title-wrap")?.textContent.trim() ?? "");
        assert(title.startsWith("Fresh Release"), `detail of ${FRESH} (${title})`);
        await sleep(300);
        await shot(STEP, "detail");
        await closeModals();
        expect(ownChanges(before, snapshot())).toEqual([FRESH]);
    });
});
