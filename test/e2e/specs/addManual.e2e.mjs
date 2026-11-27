// Step "addManual": "+" opens the add dialog, whose "Add a film by hand" opens the form with type
// Movie; a name and status Watching are chosen and saved. The note then exists in the Movie folder with exactly the
// property set of a new note, in order, and a `## Notes` section; its card is in the grid and its detail view opens.
// The edit form, reached from there, then renames it, and the note moves.
import { existsSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, fileOf, gone, openPanel, readNote, scrollToCard } from "../entries.mjs";
import { shot, until } from "../support.mjs";
import { click, type, waitForSelector } from "../ui.mjs";

const STEP = "addManual";
const NAME = "Smoke Manual Title";
const RENAMED = `${NAME} Edited`;
const ID = `Movie/${NAME}`;
const RENAMED_ID = `Movie/${RENAMED}`;
const ADD = ".hoard-list__add";
const FORM = ".modal .hoard-form";
/** The third "by hand" button of the add dialog: the film (the kinds run Anime, Series, Movies, Comics). */
const BY_HAND_FILM = ".modal .hoard-add-wizard__manual button:nth-child(3)";
const SAVE = `${FORM} .modal-button-container .mod-cta`;
/** Property set of a new film note, in order (unit-entries-from-notes § Wörtlich; Priority keeps its preset Medium). */
const EXPECTED_KEYS = ["Name", "Type", "Status", "Priority", "Rating", "Runtime", "Date Started", "Date Finished", "Date Added", "Date Modified"];
const EXPECTED_VALUES = { Name: NAME, Type: "Movie", Status: "Watching", Priority: "Medium", Rating: "0", Runtime: "0", "Date Started": "", "Date Finished": "" };

/** Accessible names of the fields in English and German. */
const LABELS = { Type: ["Type", "Typ"], Title: ["Title", "Titel"], Status: ["Status"] };

/** A field of the open form by its accessible name, in either UI language. */
const field = (label) => LABELS[label].map((l) => `${FORM} [aria-label='${l}']`).join(", ");

/** Picks an option of a select the way a user's pick ends: value set, change event fired. Native pop-ups are not scriptable. */
async function choose(label, value) {
    const done = await browser.execute(
        (sel, v) => {
            const el = window.document.querySelector(sel);
            if (!el) return "missing";
            el.value = v;
            el.dispatchEvent(new Event("change"));
            return el.value;
        },
        field(label),
        value,
    );
    expect(done).toBe(value);
}

/** Clicks the text field and appends `text` at its end. */
async function append(label, text) {
    await click(field(label));
    await browser.execute((sel) => {
        const el = window.document.querySelector(sel);
        el.setSelectionRange(el.value.length, el.value.length);
    }, field(label));
    await type(text);
}

describe(STEP, () => {
    it("adds a film by hand: the new note has the property set of a new note, in order", async () => {
        expect(existsSync(fileOf(ID))).toBe(false);
        expect(existsSync(fileOf(RENAMED_ID))).toBe(false);
        await openPanel();
        await click(ADD);
        await click(BY_HAND_FILM);
        await waitForSelector(FORM);
        await shot(STEP, "open");
        // the button presets the type
        expect(await browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", field("Type"))).toBe("Movie");
        await append("Title", NAME);
        await choose("Status", "Watching");
        await shot(STEP, "filled");
        await click(SAVE);
        await until("note created", () => existsSync(fileOf(ID)));
        await scrollToCard(ID);
        await until("add dialog closed", () => gone(FORM));
        // the detail view of the new entry opens after adding
        await waitForSelector(DETAIL);
        await shot(STEP, "added");

        const { props, body } = readNote(ID);
        expect([...props.keys()]).toEqual(EXPECTED_KEYS);
        expect(props.has("Progress")).toBe(false);
        for (const [key, value] of Object.entries(EXPECTED_VALUES)) expect(`${key}: ${props.get(key)}`).toBe(`${key}: ${value}`);
        expect(props.get("Date Added")).not.toBe("");
        expect(props.get("Date Modified")).toBe(props.get("Date Added"));
        expect(body.trimStart().startsWith("## Notes")).toBe(true);
    });

    it("renames it through the edit form of its detail view: the note moves", async () => {
        await click(`${DETAIL} .hoard-detail__footer .mod-cta`);
        await waitForSelector(FORM);
        await append("Title", RENAMED.slice(NAME.length));
        await shot(STEP, "edit");
        await click(SAVE);
        await until("note moved", () => existsSync(fileOf(RENAMED_ID)) && !existsSync(fileOf(ID)));
        await until("edit dialog closed", () => gone(FORM));
        expect(readNote(RENAMED_ID).props.get("Name")).toBe(RENAMED);
    });
});
