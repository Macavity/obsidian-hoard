// Step "rewriteAll": "Rewrite properties" in the settings asks with the number of notes, then rewrites every note.
// Afterwards no note's text below the properties changed and no Date Modified moved; in the note with a foreign
// property and unreadable values, the foreign property stays byte-identical and the unreadable Rating and Favorite keep
// their values. All notes are put back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { gone, noticeShown, openSettings, parseNote, readNote, sleep, until } from "../entries.mjs";
import { ALL_TITLES, changedNotes, restore, snapshot } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Movie/Broken Favourite";
const ROW = ["Rewrite all note properties", "Alle Notiz-Eigenschaften neu schreiben"];
const DONE = ["Done:", "Fertig:"];

const unquote = (v) => v?.replace(/^(["'])(.*)\1$/, "$2");
const bodyOf = (text) => parseNote(text).body;
const dateModified = (text) => /^Date Modified:(.*)$/m.exec(text)?.[1].trim() ?? null;

/** Marks the button of the rewrite row. */
const markButton = () =>
    evalJs(`(() => {
    const name = [...document.querySelectorAll('.setting-item .setting-item-name')].find((el) => ${JSON.stringify(ROW)}.includes(el.textContent.trim()));
    const btn = name?.closest('.setting-item')?.querySelector('.setting-item-control button');
    if (!btn) return 'false';
    btn.setAttribute('data-hoard-smoke', 'rewrite');
    return 'true';
})()`) === "true";

function check(ctx, before) {
    const after = snapshot();
    const changed = changedNotes(before, after);
    for (const id of changed) {
        const [a, b] = [before.get(id), after.get(id)];
        if (b === undefined) ctx.fail(`${id} is gone`);
        else if (bodyOf(a) !== bodyOf(b)) ctx.fail(`${id}: note text changed`);
        // a note without one gets the empty property, as every note has it; a stamp would be a value
        else if (dateModified(a) !== dateModified(b) && !(dateModified(a) === null && /^(""|)$/.test(dateModified(b)))) ctx.fail(`${id}: Date Modified ${dateModified(a)} → ${dateModified(b)}`);
    }
    const note = readNote(ID);
    const raw = before.get(ID);
    assert(/^Mood: rainy$/m.test(note.text), `${ID}: foreign property kept as "Mood: rainy"`);
    if (unquote(note.props.get("Rating")) !== "oops") ctx.fail(`${ID}: Rating is ${note.props.get("Rating")}`);
    if (unquote(note.props.get("Favorite")) !== "yes") ctx.fail(`${ID}: Favorite is ${note.props.get("Favorite")}`);
    assert(bodyOf(note.text) === bodyOf(raw), `${ID}: note text changed`);
    console.log(`rewriteAll (${ctx.variant}): ${changed.length} notes rewritten with changes`);
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openSettings();
        await until("rewrite row", markButton);
        await click("[data-hoard-smoke='rewrite']");
        await waitForSelector(".modal .hoard-confirm__body");
        const body = evalJs("document.querySelector('.modal .hoard-confirm__body').textContent");
        assert(new RegExp(`\\b${ALL_TITLES}\\b`).test(body), `the question counts ${ALL_TITLES} notes (${body})`);
        ctx.shot("confirm");
        await click(".modal .hoard-confirm__body ~ .modal-button-container .mod-warning");
        await until("done notice", () => noticeShown(DONE), 30000);
        await sleep(500);
        ctx.shot("done");
        check(ctx, before);
    } finally {
        evalJs("(app.setting.close(), 'ok')");
        await until("settings closed", () => gone(".modal-container, .modal-bg"));
        await closeModals();
        await restore(before);
    }
}

export const rewriteAllStep = { name: "rewriteAll", run };
