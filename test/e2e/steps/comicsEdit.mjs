// Step "comicsEdit": the edit form of a volume-mode comic switched to "Chapters" asks before it takes the volumes away.
// Cancel on the question leaves the note byte-identical and the form open. Confirming removes `Volumes` (and the volume
// counts), writes the chapter counters and leaves Status, Last Read, Author, Category and the text below the properties
// as they were. The note is written back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, changedKeys, count, gone, readNote, sleep, until } from "../entries.mjs";
import { openComicDetail, pickOption, resetListState, restore, snapshot } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Comics/Paper Lanterns";
const FORM = ".modal .hoard-form";
const QUESTION = ".modal .hoard-confirm__body";
const MODE = ["Track by", "Verfolgen nach"].map((l) => `${FORM} [aria-label='${l}']`).join(", ");
const SAVE = `${FORM} .modal-button-container .mod-cta`;
/** The buttons that belong to the question, not to the form behind it. */
const REMOVE = `${QUESTION} ~ .modal-button-container .mod-warning`;
const CANCEL = `${QUESTION} ~ .modal-button-container button:not(.mod-warning)`;
const EXPECTED_CHANGES = ["Chapters Read", "Date Modified", "Progress", "Total Chapters", "Total Volumes", "Volumes", "Volumes Read"];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Switches the form to chapters and saves: the question appears. */
async function askToLoseVolumes() {
    pickOption(MODE, "chapters");
    await click(SAVE);
    await waitForSelector(QUESTION);
}

async function declined(ctx, before) {
    await askToLoseVolumes();
    const body = evalJs(`document.querySelector(${JSON.stringify(QUESTION)}).textContent`);
    assert(body.includes("Paper Lanterns"), `the question names the comic (${body})`);
    ctx.shot("question");
    await click(CANCEL);
    await until("question closed", () => gone(QUESTION));
    await sleep(1000);
    assert(readNote(ID).text === before.text, "cancelling the question changed the note");
    assert(count(FORM) === 1, "the form stays open after the question was declined");
    ctx.shot("declined");
}

async function confirmed(ctx, before) {
    await click(SAVE);
    await waitForSelector(QUESTION);
    await click(REMOVE);
    // the phone closes a dialog on an animation frame, and a covered window runs none: only then the answer is given
    await until("question closed", () => gone(QUESTION));
    await until("Volumes gone from the note", () => !readNote(ID).props.has("Volumes"), 15000);
    await until("edit form closed", () => gone(FORM));
    const now = readNote(ID);
    const changed = changedKeys(before.props, now.props);
    assert(same(changed, EXPECTED_CHANGES), `changed properties: ${changed.join(", ")}`);
    assert(now.props.get("Chapters Read") === "0" && now.props.get("Total Chapters") === "0" && now.props.get("Progress") === "0", `chapter counters ${now.props.get("Chapters Read")}/${now.props.get("Total Chapters")}, Progress ${now.props.get("Progress")}`);
    for (const key of ["Status", "Last Read", "Author", "Category"]) assert(now.props.get(key) === before.props.get(key), `${key} changed: ${now.props.get(key)}`);
    assert(now.body === before.body, "note text changed");
    ctx.shot("confirmed");
}

async function run(ctx) {
    const all = snapshot();
    const before = readNote(ID);
    assert(before.props.has("Volumes"), `${ID} starts in volume mode`);
    try {
        await openComicDetail(ID);
        await click(`${DETAIL} .hoard-detail__footer .mod-cta`); // Edit
        await waitForSelector(FORM);
        ctx.shot("form");
        await declined(ctx, before);
        await confirmed(ctx, before);
    } finally {
        await closeModals();
        await restore(all);
        await resetListState();
    }
}

export const comicsEditStep = { name: "comicsEdit", run };
