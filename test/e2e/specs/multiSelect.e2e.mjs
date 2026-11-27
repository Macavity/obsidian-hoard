// Step "multiSelect": "Select" starts the selection mode. The box on the "Anime" header of By type
// selects its three titles, and a title is marked in every shelf it stands in. "Status…" → Completed goes through the
// writer: the one anime not yet completed changes in exactly Status, Last Watched and Date Modified, the two completed
// ones stay byte-identical. A search that leaves one of the three in view shows the warning about the two hidden ones,
// and the delete question names them; it is declined and the warning leaves with the search. "None" empties the
// selection; one card picked in a strip and deleted (after the question) moves its note to the vault's trash.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, clickMarked, fileOf, parseNote, readNote } from "../entries.mjs";
import { openLibrary, ownChanges, pickOption, search, showActions, showSearch, snapshot, untilCount } from "../library.mjs";
import { assert, shot, sleep, until, vaultPath } from "../support.mjs";
import { click, count, waitForSelector } from "../ui.mjs";

const STEP = "multiSelect";
const ANIME = ["Anime/Cowboy Bebop", "Anime/Frieren", "Anime/Rewatch Club"];
const OPEN = "Anime/Rewatch Club";
const DOOMED = "Movie/Fresh Release";
const DOOMED_CARD = `[data-shelf='recentlyReleased'] .hoard-shelf__strip > [data-id='${DOOMED}']`;
const WARNING = ".hoard-watchlist__hidden-selected";
const SELECTED = ".hoard-watchlist__shelves .is-selected";

const warningText = () => browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", WARNING);

/** Marks the select box on the header "Anime (3)" of By type. */
const markAnimeBox = () =>
    browser.execute(() => {
        const header = [...window.document.querySelectorAll("[data-shelf='byType'] .hoard-shelf__header")].find(
            (h) => h.querySelector(".hoard-shelf__label")?.textContent.trim() === "Anime",
        );
        const box = header?.querySelector(".hoard-shelf__select");
        if (!box) return false;
        box.setAttribute("data-hoard-smoke", "anime-box");
        return true;
    });

/** Every card of `id` in view, in strips and grids, and whether it is marked selected. */
const marks = (id) => browser.execute((sel) => [...window.document.querySelectorAll(sel)].map((c) => c.classList.contains("is-selected")), `[data-id='${id}']`);

describe(STEP, () => {
    /** Every note before the spec. */
    let before;

    it("the box on the Anime header selects its three titles, marked in every shelf", async () => {
        before = snapshot();
        await openLibrary();
        await showActions();
        await click(".hoard-watchlist__select");
        // entering the selection mode repaints the headers and drops a mark set just before: mark and click again then
        await clickMarked("box on the Anime header", markAnimeBox, "[data-hoard-smoke='anime-box']");
        await until("Anime box ticked", () =>
            browser.execute(() => window.document.querySelector("[data-shelf='byType'] .hoard-shelf__select.is-all")?.getAttribute("aria-pressed") === "true"),
        );
        const shown = await marks(OPEN);
        assert(shown.length >= 2 && shown.every(Boolean), `${OPEN} marked in every shelf (${JSON.stringify(shown)})`);
        await showActions();
        await waitForSelector(".hoard-action-bar");
        await sleep(300);
        await shot(STEP, "selected");
    });

    it("Status → Completed changes exactly the one open anime", async () => {
        await pickOption(".hoard-action-bar__status", "Completed");
        await until(`${OPEN} completed on disk`, () => readNote(OPEN).props.get("Status") === "Completed", 15000);
        await sleep(500);
        const changed = ownChanges(new Map(ANIME.map((id) => [id, before.get(id)])), new Map(ANIME.map((id) => [id, readNote(id).text])));
        // Frieren may be filled from its sources while this runs, which ownChanges leaves out; the status action itself
        // must not have touched any selected anime but the open one
        expect(changed).toEqual([OPEN]);
        for (const id of ANIME.filter((a) => a !== OPEN)) {
            const touched = changedKeys(parseNote(before.get(id)).props, readNote(id).props).filter((k) => k === "Status" || k === "Last Watched");
            expect(touched).toEqual([]);
        }
        const was = parseNote(before.get(OPEN));
        expect(changedKeys(was.props, readNote(OPEN).props)).toEqual(["Date Modified", "Last Watched", "Status"]);
        expect(readNote(OPEN).body).toBe(was.body);
        expect(await count(SELECTED)).toBeGreaterThan(0);
        await shot(STEP, "status-set");
    });

    it("a search hides two of the three: warning, the question names them, declined", async () => {
        // "Frieren" leaves one of the three selected anime in view: the other two are announced and named in the question
        expect(await warningText()).toBe("");
        await showSearch();
        await search("Frieren");
        await untilCount(1, "only Frieren in view");
        await until("warning about hidden titles", async () => /^2\b/.test(await warningText()));
        expect(await browser.execute((sel) => window.document.querySelector(sel).getAttribute("role"), WARNING)).toBe("status");
        const box = await browser.execute((sel) => {
            const b = window.document.querySelector(sel).getBoundingClientRect();
            return { h: b.height, w: b.width };
        }, WARNING);
        assert(box.h > 0 && box.w > 0, `the warning is shown (${JSON.stringify(box)})`);
        await shot(STEP, "hidden-warning");
        await showActions();
        await click(".hoard-action-bar__delete");
        await waitForSelector(".modal .hoard-confirm__body");
        const question = await browser.execute(() => window.document.querySelector(".modal .hoard-confirm__body").textContent);
        assert(/\b3\b/.test(question) && /\(2 (of them hidden|davon ausgeblendet)\)/.test(question), `the question names the hidden ones (${question})`);
        await shot(STEP, "confirm-hidden");
        await click(".modal .modal-button-container button:not(.mod-warning)");
        await until("question closed", async () => (await count(".modal .hoard-confirm__body")) === 0);
        await showSearch();
        await click(".hoard-search__clear");
        await until("warning gone with the search", async () => (await warningText()) === "");
        expect(await count(SELECTED)).toBeGreaterThan(0);
    });

    it("None empties the selection; one card deleted moves its note to the trash", async () => {
        await showActions();
        await click(".hoard-watchlist__select-all"); // "None" while something is selected
        await until("selection empty", async () => (await count(SELECTED)) === 0);
        await click(DOOMED_CARD);
        await until(`${DOOMED} selected`, () => browser.execute((sel) => !!window.document.querySelector(sel)?.classList.contains("is-selected"), DOOMED_CARD));
        await showActions();
        await click(".hoard-action-bar__delete");
        await waitForSelector(".modal .hoard-confirm__body");
        await shot(STEP, "confirm");
        await click(".modal .modal-button-container .mod-warning");
        await until(`${DOOMED} gone from the vault`, () => !existsSync(fileOf(DOOMED)), 15000);
        expect(await browser.executeObsidian(({ app }) => app.vault.getConfig("trashOption"))).toBe("local");
        await until("note in the vault's trash", () => existsSync(join(vaultPath(), ".trash", "Fresh Release.md")));
        await until("card gone", async () => (await count(`[data-id='${DOOMED}']`)) === 0);
        expect(await count(".hoard-watchlist__select")).toBe(1);
        await shot(STEP, "deleted");
    });

    it("changed exactly the open anime and the deleted film", () => {
        expect(ownChanges(before, snapshot())).toEqual([OPEN, DOOMED].sort());
    });
});
