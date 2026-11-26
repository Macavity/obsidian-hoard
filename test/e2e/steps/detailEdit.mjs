// Step "detailEdit": a card opens the detail view; status (pill menu), rating (third star) and notes (typed, then the
// view is closed with Escape, on the phone with its close button, while the field has the focus) are changed. The note on disk then differs in exactly
// `Status`, `Rating`, `Date Modified` and the text under `## Notes`; every other property and the rest of the body stay.
// The note is written back at the end, so the phone variant starts from the same state.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, VAULT_PATH, waitFor } from "../../../scripts/lib/cli.mjs";
import { click, press, type, waitForSelector } from "../ui.mjs";

const ID = "Movie/Unseen";
const FILE = join(VAULT_PATH, "Hoard", `${ID}.md`);
const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
const CARD = `.hoard-card-grid > [data-id='${ID}']`;
const DETAIL = ".modal .hoard-detail";
const STATUS = `${DETAIL} .hoard-detail__status`;
const STAR = `${DETAIL} .hoard-detail__rating .hoard-star-rating__star:nth-child(3)`;
const NOTES = `${DETAIL} .hoard-detail__notes-input`;
const PICK = "[data-hoard-smoke='menu-pick']";
/** The status label in English and German. */
const DROPPED = ["Dropped", "Abgebrochen"];
const MARKER = " Smoke detail edit.";
const EXPECTED_CHANGES = ["Date Modified", "Rating", "Status"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** waitFor with the awaited state in its error. */
async function until(what, fn, timeoutMs = 10000) {
    try {
        return await waitFor(fn, timeoutMs, 250);
    } catch (e) {
        throw new Error(`${what}: ${e.message}`);
    }
}

/** Properties as raw `key: value` lines and the body after the closing `---`. */
function readNote() {
    const text = readFileSync(FILE, "utf8");
    const end = text.indexOf("\n---\n", 4);
    const props = new Map();
    let key = null;
    for (const line of text.slice(4, end).split("\n")) {
        const m = /^([^\s:][^:]*):(.*)$/.exec(line);
        if (m) {
            key = m[1];
            props.set(key, m[2].trim());
        } else if (key) props.set(key, `${props.get(key)}\n${line}`);
    }
    return { text, props, body: text.slice(end + 5) };
}

const changedKeys = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort();

/** The body with the text of `## Notes` cut out. */
const withoutNotes = (body) => body.replace(/## Notes\n[\s\S]*?(?=\n## |$)/, "## Notes\n");

/** Marks the menu item whose text is one of `labels`, so a selector can reach it. */
function markMenuItem(labels) {
    return evalJs(`(() => {
    const items = [...document.querySelectorAll('.menu .menu-item')];
    const item = items.find((el) => ${JSON.stringify(labels)}.includes(el.textContent.trim()));
    if (!item) return 'false';
    item.setAttribute('data-hoard-smoke', 'menu-pick');
    return 'true';
})()`) === "true";
}

/** The cached properties of the note as Obsidian holds them now. */
const cachedStatus = () => evalJs(`String(app.metadataCache.getCache('Hoard/${ID}.md')?.frontmatter?.Status)`);

/**
 * Waits until the picked menu is gone. The phone's menu sheet and its backdrop are removed on the next animation frame
 * after the pick; a covered window runs no frames, so there they are removed here, as that frame would.
 */
async function waitMenuGone() {
    const left = () => Number(evalJs("String(document.querySelectorAll('.menu, .suggestion-bg').length)"));
    try {
        await waitFor(() => left() === 0, 2000, 250);
    } catch {
        assert(evalJs("document.visibilityState") === "hidden", "the menu stayed open after the pick in a visible window");
        evalJs("(document.querySelectorAll('.menu, .suggestion-bg').forEach((el) => el.remove()), 'ok')");
    }
}

/**
 * R14: with content taller than the dialog (filler rows in the progress section stand in for a long season list), the
 * footer sits at the bottom edge of the scrolling element. The filler is removed again.
 */
function checkPinnedFooter() {
    const gap = Number(evalJs(`(() => {
    const host = document.querySelector('.modal .hoard-detail__progress');
    const filler = host.createDiv();
    for (let i = 0; i < 60; i++) filler.createDiv({ text: 'filler' });
    const footer = document.querySelector('.modal .hoard-detail__footer').getBoundingClientRect();
    const scroller = [document.querySelector('.modal .modal-content'), document.querySelector('.modal')].find((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight);
    const gap = scroller ? scroller.getBoundingClientRect().bottom - footer.bottom : -1;
    filler.remove();
    return String(gap);
})()`));
    // layout positions are fractional at a device pixel ratio of 2: a footer on the edge may read a hair below it
    assert(gap > -0.5 && gap <= 2, `footer pinned to the bottom of the scrolling dialog (gap ${gap})`);
}

/**
 * R13: the dialog does not scroll sideways, and every button and input lies within its left and right edge (the
 * vertical axis may scroll, so only the horizontal one is checked).
 */
function checkNoOverflow() {
    const result = evalJs(`(() => {
    const modal = document.querySelector('.modal');
    const box = modal.getBoundingClientRect();
    const outside = [...modal.querySelectorAll('.hoard-detail button, .hoard-detail input, .hoard-detail textarea')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1); })
        .map((el) => el.className || el.tagName);
    return JSON.stringify({ scroll: modal.scrollWidth, client: modal.clientWidth, outside });
})()`);
    const { scroll, client, outside } = JSON.parse(result);
    assert(scroll <= client + 1, `detail dialog overflows horizontally (scrollWidth ${scroll} > clientWidth ${client})`);
    assert(outside.length === 0, `controls outside the detail dialog: ${outside.join(", ")}`);
}

async function openDetail() {
    await waitFor(() => evalJs(`String(!!app.commands.commands['${COMMAND}'])`) === "true", 30000, 250);
    evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
    evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
    await waitForSelector(CARD);
    await click(CARD);
    await waitForSelector(DETAIL);
    // the notes field is filled from the note asynchronously
    await until("notes read from the note", () => evalJs(`document.querySelector(${JSON.stringify(NOTES)})?.value ?? ''`).length > 0);
}

async function edit(before, ctx) {
    await click(STATUS);
    await until("status menu", () => markMenuItem(DROPPED));
    ctx.shot("status-menu");
    await click(PICK);
    await until("Status: Dropped on disk", () => readNote().props.get("Status") === "Dropped");
    await waitMenuGone();

    await click(STAR);
    await until("Rating: 3 on disk", () => readNote().props.get("Rating") === "3");

    await click(NOTES);
    // the click put the caret where it landed: append at the end
    evalJs(`(() => { const el = document.querySelector(${JSON.stringify(NOTES)}); el.setSelectionRange(el.value.length, el.value.length); return 'ok'; })()`);
    await type(MARKER);
    await sleep(200);
    ctx.shot("edited");
    // closing with the focus still in the field saves the notes too (R6): Escape on desktop, the close button on
    // the phone, which has no Escape key
    if (ctx.variant === "phone") await click(".modal .modal-header-button, .modal .modal-close-button");
    else await press("Escape");
    await until("notes saved on close", () => readNote().body.includes(MARKER.trim()));

    const after = readNote();
    const changed = changedKeys(before.props, after.props);
    assert(JSON.stringify(changed) === JSON.stringify(EXPECTED_CHANGES), `changed properties: ${changed.join(", ")}`);
    assert(withoutNotes(after.body) === withoutNotes(before.body), "body outside ## Notes changed");
    const notesBefore = /## Notes\n([\s\S]*)/.exec(before.body)?.[1].trim();
    assert(after.body.includes(`${notesBefore}${MARKER}`), `notes text: ${JSON.stringify(after.body)}`);
}

async function run(ctx) {
    const before = readNote();
    assert(before.props.get("Status") === "Plan to watch" && before.props.get("Rating") === "0", `${ID} starts as Plan to watch, unrated`);
    try {
        await openDetail();
        ctx.shot("open");
        checkNoOverflow();
        checkPinnedFooter();
        await edit(before, ctx);
    } finally {
        evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);
        // back to the committed note; Obsidian must have read it before the next variant starts
        if (readFileSync(FILE, "utf8") !== before.text) {
            writeFileSync(FILE, before.text);
            await waitFor(() => cachedStatus() === "Plan to watch", 15000, 250);
        }
    }
}

export const detailEditStep = { name: "detailEdit", run };
