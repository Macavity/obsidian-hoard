// Step "sourcesEdit": the edit form, reached from the detail view, adds a category and sets the trailer address. The
// note then differs in `Category` (the chip appended), `Trailer` and the `Date Modified` stamp only. Opened again, the
// detail view shows the new chip and a trailer button that plays the address. The note is written back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, changedKeys, closePanel, count, gone, listOf, openDetail, readNote, restoreNote, sleep, texts, until } from "../entries.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const ID = "Movie/Home Video";
const FORM = ".modal .hoard-form";
const CATEGORY = "Smoke Category";
const TRAILER = "https://www.youtube.com/watch?v=smoke000001";
/** The trailer field by its accessible name, in English and German. */
const TRAILER_FIELD = ["Trailer URL", "Trailer-Adresse"].map((l) => `${FORM} [aria-label='${l}']`).join(", ");

async function edit(ctx) {
    await click(`${DETAIL} .hoard-detail__footer .mod-cta`);
    await waitForSelector(FORM);
    await click(`${FORM} .hoard-chips__input`);
    await type(CATEGORY);
    await press("Enter");
    await until("category chip", () => texts(`${FORM} .hoard-chips__chip-text`).includes(CATEGORY));
    await click(TRAILER_FIELD);
    await type(TRAILER);
    assert(evalJs(`document.querySelector(${JSON.stringify(TRAILER_FIELD)}).value`) === TRAILER, "trailer typed");
    ctx.shot("form");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("Trailer on disk", () => readNote(ID).props.get("Trailer") === TRAILER);
    await until("edit form closed", () => gone(FORM));
}

function checkNote(before) {
    const after = readNote(ID);
    const changed = changedKeys(before.props, after.props);
    assert(JSON.stringify(changed) === JSON.stringify(["Category", "Date Modified", "Trailer"]), `changed properties: ${changed.join(", ")}`);
    const categories = listOf(after.props.get("Category"));
    assert(JSON.stringify(categories) === JSON.stringify(["Family", CATEGORY]), `Category: ${categories.join(", ")}`);
    assert(after.body === before.body, "body changed");
}

async function checkDetail(ctx) {
    await closeModals();
    await openDetail(ID);
    await until("new chip in the detail view", () => texts(`${DETAIL} .hoard-detail__category`).includes(CATEGORY));
    assert(count(`${DETAIL} .hoard-trailer-btn--play`) === 1, "the trailer address makes the button play");
    await sleep(300);
    ctx.shot("detail");
}

async function run(ctx) {
    const before = readNote(ID);
    assert(!before.props.has("Trailer"), `${ID} starts without a trailer`);
    try {
        await openDetail(ID);
        await edit(ctx);
        checkNote(before);
        await checkDetail(ctx);
    } finally {
        await closeModals();
        closePanel();
        await restoreNote(ID, before.text);
    }
}

export const sourcesEditStep = { name: "sourcesEdit", run };
