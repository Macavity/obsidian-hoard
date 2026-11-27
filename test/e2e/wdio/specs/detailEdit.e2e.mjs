// Port of test/e2e/steps/detailEdit.mjs: a card opens the detail view; status (pill menu), rating (third star) and
// notes (typed, then the view is closed with Escape, on the phone with its close button, while the field has the focus)
// are changed. The note on disk then differs in exactly `Status`, `Rating`, `Date Modified` and the text under
// `## Notes`; every other property and the rest of the body stay. The dialog neither overflows sideways (R13) nor lets
// its footer leave the bottom edge (R14).
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, DETAIL, mark, openDetail, readNote } from "../entries.mjs";
import { shot, sleep, until, variant } from "../support.mjs";
import { click, count, press, type } from "../ui.mjs";

const STEP = "detailEdit";
const ID = "Movie/Unseen";
const STATUS = `${DETAIL} .hoard-detail__status`;
const STAR = `${DETAIL} .hoard-detail__rating .hoard-star-rating__star:nth-child(3)`;
const NOTES = `${DETAIL} .hoard-detail__notes-input`;
const PICK = "[data-hoard-smoke='menu-pick']";
/** The status label in English and German. */
const DROPPED = ["Dropped", "Abgebrochen"];
const MARKER = " Smoke detail edit.";
const EXPECTED_CHANGES = ["Date Modified", "Rating", "Status"];

/** The body with the text of `## Notes` cut out. */
const withoutNotes = (body) => body.replace(/## Notes\n[\s\S]*?(?=\n## |$)/, "## Notes\n");

const notesValue = () => browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", NOTES);

describe(STEP, () => {
    /** The note as committed, read before anything changed it. */
    let before;

    it("opens the detail view of an unrated film", async () => {
        before = readNote(ID);
        expect(before.props.get("Status")).toBe("Plan to watch");
        expect(before.props.get("Rating")).toBe("0");
        await openDetail(ID);
        // the notes field is filled from the note asynchronously
        await until("notes read from the note", async () => (await notesValue()).length > 0);
        await shot(STEP, "open");
    });

    it("R13: does not overflow sideways", async () => {
        const { scroll, client, outside } = await browser.execute(() => {
            const modal = window.document.querySelector(".modal");
            const box = modal.getBoundingClientRect();
            const off = [...modal.querySelectorAll(".hoard-detail button, .hoard-detail input, .hoard-detail textarea")]
                .filter((el) => {
                    const r = el.getBoundingClientRect();
                    return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1);
                })
                .map((el) => el.className || el.tagName);
            return { scroll: modal.scrollWidth, client: modal.clientWidth, outside: off };
        });
        expect(scroll).toBeLessThanOrEqual(client + 1);
        expect(outside).toEqual([]);
    });

    it("R14: pins the footer to the bottom of the scrolling dialog", async () => {
        // filler rows in the progress section stand in for a long season list; removed again
        const gap = await browser.execute(() => {
            const doc = window.document;
            const host = doc.querySelector(".modal .hoard-detail__progress");
            const filler = host.createDiv();
            for (let i = 0; i < 60; i++) filler.createDiv({ text: "filler" });
            const footer = doc.querySelector(".modal .hoard-detail__footer").getBoundingClientRect();
            const scroller = [doc.querySelector(".modal .modal-content"), doc.querySelector(".modal")].find(
                (el) => ["auto", "scroll"].includes(window.getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight,
            );
            const result = scroller ? scroller.getBoundingClientRect().bottom - footer.bottom : -1;
            filler.remove();
            return result;
        });
        // layout positions are fractional at a device pixel ratio of 2: a footer on the edge may read a hair below it
        expect(gap).toBeGreaterThan(-0.5);
        expect(gap).toBeLessThanOrEqual(2);
    });

    it("changes status, rating and notes; the note on disk changes in exactly these", async () => {
        await click(STATUS);
        await until("status menu", () => mark(".menu .menu-item", DROPPED, "menu-pick"));
        await shot(STEP, "status-menu");
        await click(PICK);
        await until("Status: Dropped on disk", () => readNote(ID).props.get("Status") === "Dropped");
        await until("menu gone after the pick", async () => (await count(".menu, .suggestion-bg")) === 0, 2000);

        await click(STAR);
        await until("Rating: 3 on disk", () => readNote(ID).props.get("Rating") === "3");

        await click(NOTES);
        // the click put the caret where it landed: append at the end
        await browser.execute((sel) => {
            const el = window.document.querySelector(sel);
            el.setSelectionRange(el.value.length, el.value.length);
        }, NOTES);
        await type(MARKER);
        await sleep(200);
        await shot(STEP, "edited");
        // closing with the focus still in the field saves the notes too (R6): Escape on desktop, the close button on
        // the phone, which has no Escape key
        if (variant() === "phone") await click(".modal .modal-header-button, .modal .modal-close-button");
        else await press("Escape");
        await until("notes saved on close", () => readNote(ID).body.includes(MARKER.trim()));

        const after = readNote(ID);
        expect(changedKeys(before.props, after.props)).toEqual(EXPECTED_CHANGES);
        expect(withoutNotes(after.body)).toBe(withoutNotes(before.body));
        const notesBefore = /## Notes\n([\s\S]*)/.exec(before.body)?.[1].trim();
        expect(after.body).toContain(`${notesBefore}${MARKER}`);
    });
});
