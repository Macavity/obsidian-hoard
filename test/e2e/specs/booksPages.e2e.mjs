// Step "booksPages": "+" on the Books tab opens the add dialog with the book first; "Add Book by hand" opens the form.
// A title and a total of 3 pages are saved: the note exists in Books/ and the detail view of the new book opens with the
// page counter. "+1" up to the total completes it (auto-complete is on by default): Status Completed on disk and in the pill.
import { existsSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, fileOf, gone, readNote } from "../entries.mjs";
import { ALL_BOOKS, openBooks, untilCount } from "../library.mjs";
import { shot, until } from "../support.mjs";
import { click, closeModals, typeInto, waitForSelector } from "../ui.mjs";

const STEP = "booksPages";
const NAME = "Smoke Book";
const ID = `Books/${NAME}`;
const FORM = ".modal .hoard-form";
const WIZARD = ".modal .hoard-add-wizard";
const MANUAL = `${WIZARD} .hoard-add-wizard__manual button`;
const PLUS = `${DETAIL} [data-action='page-plus']`;
const STATUS = `${DETAIL} .hoard-detail__status`;
const COMPLETED = ["Completed", "Abgeschlossen"];
const LABELS = { title: ["Title", "Titel"], total: ["Total pages", "Seiten gesamt"] };

/** A field of the open form by its accessible name, in either UI language. */
const field = (labels) => labels.map((l) => `${FORM} [aria-label='${l}']`).join(", ");

const pill = () => browser.execute((sel) => window.document.querySelector(sel)?.textContent.trim() ?? "", STATUS);

describe(STEP, () => {
    it("adds a book by hand from the Books tab: the book's button comes first", async () => {
        expect(existsSync(fileOf(ID))).toBe(false);
        await openBooks();
        await click(".hoard-list__add");
        await waitForSelector(MANUAL);
        const first = await browser.execute((sel) => window.document.querySelector(sel).textContent, `${MANUAL}:first-child`);
        expect(first).toMatch(/Book|Buch/);
        await click(`${MANUAL}:first-child`);
        await waitForSelector(FORM);
        await typeInto(field(LABELS.title), NAME);
        await typeInto(field(LABELS.total), "3", { replace: true });
        await shot(STEP, "filled");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("note created", () => existsSync(fileOf(ID)), 15000);
        await waitForSelector(DETAIL, 15000);
        await until("add dialog closed", () => gone(WIZARD));
        const { props } = readNote(ID);
        expect(props.get("Total Pages")).toBe("3");
        expect(props.get("Pages Read")).toBe("0");
        await shot(STEP, "added");
    });

    it("+1 up to the total completes it", async () => {
        for (let read = 1; read <= 3; read++) {
            await click(PLUS);
            await until(`Pages Read: ${read} on disk`, () => readNote(ID).props.get("Pages Read") === String(read), 15000);
        }
        await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
        await until("the status pill says Completed", async () => COMPLETED.includes(await pill()));
        await shot(STEP, "completed");
    });

    it("the count line counts the new book", async () => {
        await closeModals();
        await untilCount(ALL_BOOKS + 1, "the new book on the count line");
    });
});
