// Step "comicsAddManual": "+" on the Comics tab opens the add dialog with the comic first; "Add Comic by hand" opens
// the form. A title, the status Reading and a total of 3 chapters are saved. The note then exists in Comics/ with
// exactly the properties of a new chapter-mode comic, in order, and a `## Notes` section (no author, category or source
// id: nothing the user did not write); the detail view of the new comic opens.
import { existsSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, count, fileOf, gone, readNote } from "../entries.mjs";
import { ALL_COMICS, openComics, pickOption, untilCount } from "../library.mjs";
import { shot, until } from "../support.mjs";
import { click, closeModals, typeInto, waitForSelector } from "../ui.mjs";

const STEP = "comicsAddManual";
const NAME = "Smoke Comic";
const ID = `Comics/${NAME}`;
const FORM = ".modal .hoard-form";
const WIZARD = ".modal .hoard-add-wizard";
const MANUAL = `${WIZARD} .hoard-add-wizard__manual button`;
/** Property set of a new chapter-mode comic note, in order. */
const EXPECTED_KEYS = ["Name", "Status", "Rating", "Chapters Read", "Total Chapters", "Date Started", "Date Finished", "Date Added", "Date Modified"];
const EXPECTED_VALUES = { Name: NAME, Status: "Reading", Rating: "0", "Chapters Read": "0", "Total Chapters": "3", "Date Started": "", "Date Finished": "" };
const LABELS = { title: ["Title", "Titel"], status: ["Status"], total: ["Total chapters", "Kapitel gesamt"] };

/** A field of the open form by its accessible name, in either UI language. */
const field = (labels) => labels.map((l) => `${FORM} [aria-label='${l}']`).join(", ");

describe(STEP, () => {
    it("adds a comic by hand from the Comics tab: the comic's button comes first", async () => {
        expect(existsSync(fileOf(ID))).toBe(false);
        await openComics();
        await click(".hoard-list__add");
        await waitForSelector(MANUAL);
        // opened from the Comics tab, the comic is the first kind
        const first = await browser.execute((sel) => window.document.querySelector(sel).textContent, `${MANUAL}:first-child`);
        expect(first).toMatch(/Comic/);
        await shot(STEP, "open");
        await click(`${MANUAL}:first-child`);
        await waitForSelector(FORM);
        await typeInto(field(LABELS.title), NAME);
        await pickOption(field(LABELS.status), "Reading");
        await typeInto(field(LABELS.total), "3", { replace: true });
        await shot(STEP, "filled");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("note created", () => existsSync(fileOf(ID)), 15000);
        await waitForSelector(DETAIL, 15000);
        await until("add dialog closed", () => gone(WIZARD));
        await shot(STEP, "added");
    });

    it("the new note has the property set of a new chapter-mode comic, in order", () => {
        const { props, body } = readNote(ID);
        expect([...props.keys()]).toEqual(EXPECTED_KEYS);
        expect(props.has("Progress")).toBe(false);
        for (const [key, value] of Object.entries(EXPECTED_VALUES)) expect(`${key}: ${props.get(key)}`).toBe(`${key}: ${value}`);
        expect(props.get("Date Added")).not.toBe("");
        expect(props.get("Date Modified")).toBe(props.get("Date Added"));
        expect(body.trimStart().startsWith("## Notes")).toBe(true);
    });

    it("its detail view shows the chapter counter and the count line counts it", async () => {
        expect(await count(`${DETAIL} [data-action='chapter-plus']`)).toBe(1);
        await closeModals();
        await untilCount(ALL_COMICS + 1, "the new comic on the count line");
    });
});
