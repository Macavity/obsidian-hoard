// Port of test/e2e/steps/sourcesEdit.mjs: the edit form, reached from the detail view, adds a category and sets the
// trailer address. The note then differs in `Category` (the chip appended), `Trailer` and the `Date Modified` stamp
// only. Opened again, the detail view shows the new chip and a trailer button that plays the address.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, changedKeys, count, gone, listOf, openDetail, readNote, texts } from "../entries.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const STEP = "sourcesEdit";
const ID = "Movie/Home Video";
const FORM = ".modal .hoard-form";
const CATEGORY = "Smoke Category";
const TRAILER = "https://www.youtube.com/watch?v=smoke000001";
/** The trailer field by its accessible name, in English and German. */
const TRAILER_FIELD = ["Trailer URL", "Trailer-Adresse"].map((l) => `${FORM} [aria-label='${l}']`).join(", ");

describe(STEP, () => {
    let before;

    it("edits category and trailer through the form", async () => {
        before = readNote(ID);
        expect(before.props.has("Trailer")).toBe(false);
        await openDetail(ID);
        await click(`${DETAIL} .hoard-detail__footer .mod-cta`);
        await waitForSelector(FORM);
        await click(`${FORM} .hoard-chips__input`);
        await type(CATEGORY);
        await press("Enter");
        await until("category chip", async () => (await texts(`${FORM} .hoard-chips__chip-text`)).includes(CATEGORY));
        await click(TRAILER_FIELD);
        await type(TRAILER);
        expect(await browser.execute((sel) => window.document.querySelector(sel).value, TRAILER_FIELD)).toBe(TRAILER);
        await shot(STEP, "form");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("Trailer on disk", () => readNote(ID).props.get("Trailer") === TRAILER);
        await until("edit form closed", () => gone(FORM));
    });

    it("the note differs in Category, Trailer and Date Modified only", () => {
        const after = readNote(ID);
        expect(changedKeys(before.props, after.props)).toEqual(["Category", "Date Modified", "Trailer"]);
        expect(listOf(after.props.get("Category"))).toEqual(["Family", CATEGORY]);
        expect(after.body).toBe(before.body);
    });

    it("the detail view shows the new chip and a trailer button that plays the address", async () => {
        await closeModals();
        await openDetail(ID);
        await until("new chip in the detail view", async () => (await texts(`${DETAIL} .hoard-detail__category`)).includes(CATEGORY));
        expect(await count(`${DETAIL} .hoard-trailer-btn--play`)).toBe(1);
        await sleep(300);
        await shot(STEP, "detail");
    });
});
