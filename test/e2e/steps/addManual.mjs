// Step "addManual": "+" opens the add dialog, whose "Add a film by hand" opens the form with type Movie; a name and
// status Watching are chosen and saved. The note then exists in the Movie folder with exactly the property set of a new
// note, in order, and a `## Notes` section; its card is in the grid and its detail view opens. The edit form, reached
// from there, then renames it, and the note moves. Both notes are removed at the end, so the phone variant starts clean.
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, obs, VAULT_PATH, waitFor } from "../../../scripts/lib/cli.mjs";
import { click, type, waitForSelector } from "../ui.mjs";

const NAME = "Smoke Manual Title";
const RENAMED = `${NAME} Edited`;
const ID = `Movie/${NAME}`;
const RENAMED_ID = `Movie/${RENAMED}`;
const fileOf = (id) => join(VAULT_PATH, "Hoard", `${id}.md`);
const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
const ADD = ".hoard-watchlist__add";
const FORM = ".modal .hoard-form";
const CARD = `.hoard-card-grid > [data-id='${ID}']`;
const DETAIL = ".modal .hoard-detail";
/** Property set of a new film note, in order (unit-entries-from-notes § Wörtlich; Priority keeps its preset Medium). */
const EXPECTED_KEYS = ["Name", "Type", "Status", "Priority", "Rating", "Progress", "Runtime", "Date Started", "Date Finished", "Date Added", "Date Modified"];
const EXPECTED_VALUES = { Name: NAME, Type: "Movie", Status: "Watching", Priority: "Medium", Rating: "0", Progress: "0", Runtime: "0", "Date Started": "", "Date Finished": "" };

/** waitFor with the awaited state in its error. */
async function until(what, fn, timeoutMs = 10000) {
    try {
        return await waitFor(fn, timeoutMs, 250);
    } catch (e) {
        throw new Error(`${what}: ${e.message}`);
    }
}

/** Properties as raw `key: value` lines in file order and the body after the closing `---`. */
function readNote(file) {
    const text = readFileSync(file, "utf8");
    const end = text.indexOf("\n---\n", 4);
    const props = new Map();
    for (const line of text.slice(4, end).split("\n")) {
        const m = /^([^\s:][^:]*):(.*)$/.exec(line);
        if (m) props.set(m[1], m[2].trim());
    }
    return { props, body: text.slice(end + 5) };
}

/** Accessible names of the fields in English and German. */
const LABELS = { Type: ["Type", "Typ"], Title: ["Title", "Titel"], Status: ["Status"] };

/** A field of the open form by its accessible name, in either UI language. */
const field = (label) => LABELS[label].map((l) => `${FORM} [aria-label='${l}']`).join(", ");

/** Picks an option of a select the way a user's pick ends: value set, change event fired. Native pop-ups are not scriptable. */
function choose(label, value) {
    const done = evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(field(label))});
    if (!el) return 'missing';
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change'));
    return el.value;
})()`);
    assert(done === value, `choose ${label} = ${value}: ${done}`);
}

/** Clicks the text field and appends `text` at its end. */
async function append(label, text) {
    await click(field(label));
    evalJs(`(() => { const el = document.querySelector(${JSON.stringify(field(label))}); el.setSelectionRange(el.value.length, el.value.length); return 'ok'; })()`);
    await type(text);
}

/**
 * True once the form's dialog is gone. The phone removes a closed dialog on an animation frame, and a covered window
 * runs none: a capture renders one, as the next frame would.
 */
function dialogGone() {
    const gone = () => evalJs(`String(document.querySelectorAll(${JSON.stringify(FORM)}).length === 0)`) === "true";
    if (gone()) return true;
    if (evalJs("document.visibilityState") === "hidden") obs("dev:cdp", { method: "Page.captureScreenshot", params: JSON.stringify({ format: "png", clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } }) });
    return gone();
}

const known = (id) => evalJs(`String(!!app.vault.getAbstractFileByPath('Hoard/${id}.md'))`) === "true";

async function openPanel() {
    await waitFor(() => evalJs(`String(!!app.commands.commands['${COMMAND}'])`) === "true", 30000, 250);
    evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
    evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
    await waitForSelector(ADD);
}

/** The last "by hand" button of the add dialog: the film (the kinds run Anime, Series, Movies). */
const BY_HAND_FILM = ".modal .hoard-add-wizard__manual button:last-child";

async function add(ctx) {
    await click(ADD);
    await click(BY_HAND_FILM);
    await waitForSelector(FORM);
    ctx.shot("open");
    const type = evalJs(`document.querySelector(${JSON.stringify(field("Type"))})?.value ?? ''`);
    assert(type === "Movie", `type preset by the button: ${type}`);
    await append("Title", NAME);
    choose("Status", "Watching");
    ctx.shot("filled");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("note created", () => existsSync(fileOf(ID)));
    await waitForSelector(CARD);
    await until("add dialog closed", () => dialogGone());
    // the detail view of the new entry opens after adding
    await waitForSelector(DETAIL);
    ctx.shot("added");

    const { props, body } = readNote(fileOf(ID));
    assert(JSON.stringify([...props.keys()]) === JSON.stringify(EXPECTED_KEYS), `property order: ${[...props.keys()].join(", ")}`);
    for (const [key, value] of Object.entries(EXPECTED_VALUES)) assert(props.get(key) === value, `${key}: ${JSON.stringify(props.get(key))}`);
    assert(props.get("Date Added") === props.get("Date Modified") && props.get("Date Added") !== "", "added and modified stamped alike");
    assert(body.trimStart().startsWith("## Notes"), `body: ${JSON.stringify(body)}`);
}

/** Detail view (open after adding) → Edit → title renamed → saved: the note moves. */
async function rename(ctx) {
    await click(`${DETAIL} .hoard-detail__footer .mod-cta`);
    await waitForSelector(FORM);
    await append("Title", RENAMED.slice(NAME.length));
    ctx.shot("edit");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("note moved", () => existsSync(fileOf(RENAMED_ID)) && !existsSync(fileOf(ID)));
    await until("edit dialog closed", () => dialogGone());
    assert(readNote(fileOf(RENAMED_ID)).props.get("Name") === RENAMED, "Name follows the rename");
}

async function run(ctx) {
    assert(!existsSync(fileOf(ID)) && !existsSync(fileOf(RENAMED_ID)), `${ID} does not exist yet`);
    try {
        await openPanel();
        await add(ctx);
        await rename(ctx);
    } finally {
        evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
        // both variants start without the note; Obsidian must have dropped it before the next one
        for (const id of [ID, RENAMED_ID]) {
            if (existsSync(fileOf(id))) unlinkSync(fileOf(id));
            await waitFor(() => !known(id), 15000, 250);
        }
    }
}

export const addManualStep = { name: "addManual", run };
