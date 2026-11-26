// Step "creditsManual": "+" before the cast opens the credit dialog; a typed name is staged with Enter and saved. The
// note then differs in `Added Cast` (the name appended) and the `Date Modified` stamp only; the detail view shows the
// name with its "x". Removing it there puts `Added Cast` back as it was: the note differs from the start in the stamp
// alone. The note is written back at the end, so the phone variant starts from the same state.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, changedKeys, clickMarked, closePanel, gone, listOf, mark, openDetail, readNote, restoreNote, sleep, texts, until } from "../entries.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const ID = "Movie/Alien";
const NAME = "Smoke Credit";
const DIALOG = ".modal .hoard-credit-dialog";
const INPUT = `${DIALOG} .hoard-credit-dialog__input`;
const ADD_CAST = "[data-hoard-smoke='add-cast']";
const REMOVE = "[data-hoard-smoke='remove-credit']";
const ORIGINAL = ["Hand Added Actor"];

/** The sources may add the TMDB id in the background while the detail view is open; that is not this step's change. */
const userChanges = (a, b) => changedKeys(a, b).filter((k) => k !== "TMDB ID");

const addedCast = () => listOf(readNote(ID).props.get("Added Cast"));

/** The cast row's "+": the last "+" of the credits (director comes first). */
function markAddCast() {
    return evalJs(`(() => {
    const buttons = [...document.querySelectorAll(${JSON.stringify(`${DETAIL} .hoard-credits__add`)})];
    const last = buttons[buttons.length - 1];
    if (!last) return 'false';
    last.setAttribute('data-hoard-smoke', 'add-cast');
    return 'true';
})()`) === "true";
}

/** The "x" of the hand-added name NAME in the detail view. */
function markRemove() {
    if (!mark(`${DETAIL} .hoard-credits__name--manual`, [NAME], "credit", true)) return false;
    return evalJs(`(() => {
    const btn = document.querySelector("[data-hoard-smoke='credit'] .hoard-credits__remove");
    if (!btn) return 'false';
    btn.setAttribute('data-hoard-smoke', 'remove-credit');
    return 'true';
})()`) === "true";
}

async function add(before, ctx) {
    await clickMarked("cast + button", markAddCast, ADD_CAST);
    await waitForSelector(INPUT);
    await click(INPUT);
    await type(NAME);
    await until("new name offered", () => evalJs(`String(!!document.querySelector(${JSON.stringify(`${DIALOG} .hoard-credit-dialog__result--new`)}))`) === "true");
    await press("Enter");
    await until("name staged", () => mark(`${DIALOG} .hoard-credit-dialog__chip-name`, [NAME], "staged"));
    ctx.shot("dialog");
    await click(`${DIALOG} .hoard-credit-dialog__buttons .mod-cta`);
    await until("Added Cast on disk", () => addedCast().includes(NAME));
    await until("credit dialog closed", () => gone(DIALOG));

    const after = readNote(ID);
    const changed = userChanges(before.props, after.props);
    assert(JSON.stringify(changed) === JSON.stringify(["Added Cast", "Date Modified"]), `changed properties: ${changed.join(", ")}`);
    assert(JSON.stringify(addedCast()) === JSON.stringify([...ORIGINAL, NAME]), `Added Cast: ${addedCast().join(", ")}`);
    assert(after.body === before.body, "body changed");
}

async function remove(before, ctx) {
    // the cast has five names now; saving opened its row, so the new one is not behind "+1 more"
    await until("hand-added name in the detail view", markRemove);
    const more = texts(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__more`);
    assert(!more.some((m) => m.startsWith("+")), `the cast row stays closed: ${more.join(", ")}`);
    await sleep(300);
    ctx.shot("added");
    await clickMarked("x of the hand-added name", markRemove, REMOVE);
    await until("Added Cast restored on disk", () => JSON.stringify(addedCast()) === JSON.stringify(ORIGINAL));
    await sleep(300);
    ctx.shot("removed");
    const changed = userChanges(before.props, readNote(ID).props);
    assert(JSON.stringify(changed) === JSON.stringify(["Date Modified"]), `after removing, changed properties: ${changed.join(", ")}`);
    assert(readNote(ID).body === before.body, "body changed");
}

async function run(ctx) {
    const before = readNote(ID);
    assert(JSON.stringify(addedCast()) === JSON.stringify(ORIGINAL), `${ID} starts with Added Cast ${ORIGINAL.join(", ")}`);
    try {
        await openDetail(ID);
        await add(before, ctx);
        await remove(before, ctx);
    } finally {
        await closeModals();
        closePanel();
        await restoreNote(ID, before.text);
    }
}

export const creditsManualStep = { name: "creditsManual", run };
