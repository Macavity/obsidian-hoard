// Step "comicsAddManual": "+" on the Comics tab opens the add dialog with the comic first; "Add Comic by hand" opens
// the form. A title, the status Reading and a total of 3 chapters are saved. The note then exists in Comics/ with
// exactly the properties of a new chapter-mode comic, in order, and a `## Notes` section (no author, category or source
// id: nothing the user did not write); the detail view of the new comic opens. The note is removed at the end, so the
// phone variant starts clean.
import { existsSync } from "node:fs";
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, closePanel, count, fileOf, gone, readNote, removeNote, until } from "../entries.mjs";
import { ALL_COMICS, openComics, pickOption, resetListState, untilCount } from "../library.mjs";
import { click, closeModals, typeInto, waitForSelector } from "../ui.mjs";

const NAME = "Smoke Comic";
const ID = `Comics/${NAME}`;
const FORM = ".modal .hoard-form";
const WIZARD = ".modal .hoard-add-wizard";
const MANUAL = `${WIZARD} .hoard-add-wizard__manual button`;
/** Property set of a new chapter-mode comic note, in order. */
const EXPECTED_KEYS = ["Name", "Status", "Rating", "Progress", "Chapters Read", "Total Chapters", "Date Started", "Date Finished", "Date Added", "Date Modified"];
const EXPECTED_VALUES = { Name: NAME, Status: "Reading", Rating: "0", Progress: "0", "Chapters Read": "0", "Total Chapters": "3", "Date Started": "", "Date Finished": "" };
const LABELS = { title: ["Title", "Titel"], status: ["Status"], total: ["Total chapters", "Kapitel gesamt"] };

/** A field of the open form by its accessible name, in either UI language. */
const field = (labels) => labels.map((l) => `${FORM} [aria-label='${l}']`).join(", ");

async function add(ctx) {
    await click(".hoard-list__add");
    await waitForSelector(MANUAL);
    // opened from the Comics tab, the comic is the first kind
    const first = evalJs(`document.querySelector(${JSON.stringify(`${MANUAL}:first-child`)}).textContent`);
    assert(/Comic/.test(first), `the first "by hand" button is the comic's (${first})`);
    ctx.shot("open");
    await click(`${MANUAL}:first-child`);
    await waitForSelector(FORM);
    await typeInto(field(LABELS.title), NAME);
    pickOption(field(LABELS.status), "Reading");
    await typeInto(field(LABELS.total), "3", { replace: true });
    ctx.shot("filled");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("note created", () => existsSync(fileOf(ID)), 15000);
    await waitForSelector(DETAIL, 15000);
    await until("add dialog closed", () => gone(WIZARD));
    ctx.shot("added");
}

function checkNote() {
    const { props, body } = readNote(ID);
    assert(JSON.stringify([...props.keys()]) === JSON.stringify(EXPECTED_KEYS), `property order: ${[...props.keys()].join(", ")}`);
    for (const [key, value] of Object.entries(EXPECTED_VALUES)) assert(props.get(key) === value, `${key}: ${JSON.stringify(props.get(key))}`);
    assert(props.get("Date Added") === props.get("Date Modified") && props.get("Date Added") !== "", "added and modified stamped alike");
    assert(body.trimStart().startsWith("## Notes"), `body: ${JSON.stringify(body)}`);
}

async function run(ctx) {
    assert(!existsSync(fileOf(ID)), `${ID} does not exist yet`);
    try {
        await openComics();
        await add(ctx);
        checkNote();
        // the detail view of the new comic: the chapter counter of its mode
        assert(count(`${DETAIL} [data-action='chapter-plus']`) === 1, "the detail view shows the chapter counter");
        await closeModals();
        await untilCount(ALL_COMICS + 1, "the new comic on the count line");
    } finally {
        await closeModals();
        closePanel();
        await removeNote(ID);
        await resetListState();
    }
}

export const comicsAddManualStep = { name: "comicsAddManual", run };
