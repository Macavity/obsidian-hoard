// Port of test/e2e/steps/creditsManual.mjs: "+" before the cast opens the credit dialog; a typed name is staged with Enter
// and saved. The note then differs in `Added Cast` (the name appended) and the `Date Modified` stamp only; the detail
// view shows the name with its "x". Removing it there puts `Added Cast` back as it was: the note differs from the start
// in the stamp alone. No restore at the end: every variant has its own copy of the vault.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, clickMarked, closePanel, DETAIL, gone, listOf, mark, openDetail, readNote, texts } from "../entries.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const STEP = "creditsManual";
const ID = "Movie/Alien";
const NAME = "Smoke Credit";
const DIALOG = ".modal .hoard-credit-dialog";
const INPUT = `${DIALOG} .hoard-credit-dialog__input`;
const ADD_CAST = "[data-hoard-smoke='add-cast']";
const REMOVE = "[data-hoard-smoke='remove-credit']";
const ORIGINAL = ["Hand Added Actor"];

/** The sources may add the TMDB id in the background while the detail view is open; that is not this spec's change. */
const userChanges = (a, b) => changedKeys(a, b).filter((k) => k !== "TMDB ID");

const addedCast = () => listOf(readNote(ID).props.get("Added Cast"));

/** The cast row's "+": the last "+" of the credits (director comes first). */
const markAddCast = () =>
    browser.execute((sel) => {
        const buttons = [...window.document.querySelectorAll(sel)];
        const last = buttons[buttons.length - 1];
        if (!last) return false;
        last.setAttribute("data-hoard-smoke", "add-cast");
        return true;
    }, `${DETAIL} .hoard-credits__add`);

/** The "x" of the hand-added name NAME in the detail view. */
async function markRemove() {
    if (!(await mark(`${DETAIL} .hoard-credits__name--manual`, [NAME], "credit", true))) return false;
    return browser.execute(() => {
        const btn = window.document.querySelector("[data-hoard-smoke='credit'] .hoard-credits__remove");
        if (!btn) return false;
        btn.setAttribute("data-hoard-smoke", "remove-credit");
        return true;
    });
}

describe("creditsManual", () => {
    let before;

    it("adds a name through the credit dialog; only Added Cast and Date Modified change", async () => {
        before = readNote(ID);
        expect(addedCast()).toEqual(ORIGINAL);

        await openDetail(ID);
        await clickMarked("cast + button", markAddCast, ADD_CAST);
        await waitForSelector(INPUT);
        await click(INPUT);
        await type(NAME);
        await until("new name offered", async () => (await browser.execute((sel) => !!window.document.querySelector(sel), `${DIALOG} .hoard-credit-dialog__result--new`)) === true);
        await press("Enter");
        await until("name staged", () => mark(`${DIALOG} .hoard-credit-dialog__chip-name`, [NAME], "staged"));
        await shot(STEP, "dialog");
        await click(`${DIALOG} .hoard-credit-dialog__buttons .mod-cta`);
        await until("Added Cast on disk", () => addedCast().includes(NAME));
        await until("credit dialog closed", () => gone(DIALOG));

        const after = readNote(ID);
        expect(userChanges(before.props, after.props)).toEqual(["Added Cast", "Date Modified"]);
        expect(addedCast()).toEqual([...ORIGINAL, NAME]);
        expect(after.body).toBe(before.body);
    });

    it("removes the name in the detail view; Added Cast is back as it was", async () => {
        // the cast has five names now; saving opened its row, so the new one is not behind "+1 more"
        await until("hand-added name in the detail view", markRemove);
        const more = await texts(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__more`);
        expect(more.some((m) => m.startsWith("+"))).toBe(false);
        await sleep(300);
        await shot(STEP, "added");
        await clickMarked("x of the hand-added name", markRemove, REMOVE);
        await until("Added Cast restored on disk", () => JSON.stringify(addedCast()) === JSON.stringify(ORIGINAL));
        await sleep(300);
        await shot(STEP, "removed");
        expect(userChanges(before.props, readNote(ID).props)).toEqual(["Date Modified"]);
        expect(readNote(ID).body).toBe(before.body);

        await closeModals();
        await closePanel();
    });
});
