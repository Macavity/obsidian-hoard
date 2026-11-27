// Step "comicsEdit": the edit form of a volume-mode comic switched to "Chapters" asks before it takes the volumes away.
// Cancel on the question leaves the note byte-identical and the form open. Confirming removes `Volumes` (and the volume
// counts), writes the chapter counters and leaves Status, Last Read, Author, Category and the text below the properties
// as they were.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, changedKeys, count, gone, readNote } from "../entries.mjs";
import { openComicDetail, pickOption } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "comicsEdit";
const ID = "Comics/Paper Lanterns";
const FORM = ".modal .hoard-form";
const QUESTION = ".modal .hoard-confirm__body";
const MODE = ["Track by", "Verfolgen nach"].map((l) => `${FORM} [aria-label='${l}']`).join(", ");
const SAVE = `${FORM} .modal-button-container .mod-cta`;
/** The buttons that belong to the question, not to the form behind it. */
const REMOVE = `${QUESTION} ~ .modal-button-container .mod-warning`;
const CANCEL = `${QUESTION} ~ .modal-button-container button:not(.mod-warning)`;
const EXPECTED_CHANGES = ["Chapters Read", "Date Modified", "Progress", "Total Chapters", "Total Volumes", "Volumes", "Volumes Read"];

describe(STEP, () => {
    let before;

    it("switching a volume-mode comic to chapters and saving asks; declining changes nothing", async () => {
        before = readNote(ID);
        expect(before.props.has("Volumes")).toBe(true);
        await openComicDetail(ID);
        await click(`${DETAIL} .hoard-detail__footer .mod-cta`); // Edit
        await waitForSelector(FORM);
        await shot(STEP, "form");
        await pickOption(MODE, "chapters");
        await click(SAVE);
        await waitForSelector(QUESTION);
        const body = await browser.execute((sel) => window.document.querySelector(sel).textContent, QUESTION);
        expect(body).toContain("Paper Lanterns");
        await shot(STEP, "question");
        await click(CANCEL);
        await until("question closed", () => gone(QUESTION));
        await sleep(1000);
        expect(readNote(ID).text).toBe(before.text);
        expect(await count(FORM)).toBe(1);
        await shot(STEP, "declined");
    });

    it("confirming removes the volumes and writes the chapter counters, the rest stays", async () => {
        await click(SAVE);
        await waitForSelector(QUESTION);
        await click(REMOVE);
        await until("question closed", () => gone(QUESTION));
        await until("Volumes gone from the note", () => !readNote(ID).props.has("Volumes"), 15000);
        await until("edit form closed", () => gone(FORM));
        const now = readNote(ID);
        expect(changedKeys(before.props, now.props)).toEqual(EXPECTED_CHANGES);
        expect([now.props.get("Chapters Read"), now.props.get("Total Chapters"), now.props.get("Progress")]).toEqual(["0", "0", "0"]);
        for (const key of ["Status", "Last Read", "Author", "Category"]) expect(`${key}: ${now.props.get(key)}`).toBe(`${key}: ${before.props.get(key)}`);
        expect(now.body).toBe(before.body);
        await shot(STEP, "confirmed");
    });
});
