// Step "rewriteAll": "Rewrite properties" in the settings asks with the number of notes, then rewrites every note.
// Afterwards no note's text below the properties changed and no Date Modified moved; in the note with a foreign
// property and unreadable values, the foreign property stays byte-identical and the unreadable Rating and Favorite keep
// their values. Two notes whose properties the reader takes but the writer cannot parse fail without a notice each:
// the run shows exactly one notice, which names both. All notes are put back at the end, the broken two removed.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { gone, openSettings, parseNote, readNote, sleep, until } from "../entries.mjs";
import { ALL_COMICS, ALL_TITLES, changedNotes, restore, snapshot, writeNote } from "../library.mjs";
import { click, closeModals, renderFrame, waitForSelector } from "../ui.mjs";

const ID = "Movie/Broken Favourite";
const ROW = ["Rewrite all note properties", "Alle Notiz-Eigenschaften neu schreiben"];
const DONE = ["Done:", "Fertig:"];
const PROGRESS = ["Rewriting properties", "Eigenschaften werden neu geschrieben"];
/**
 * Notes the metadata cache reads (it ends the properties at "---x") while the writer's YAML parser does not: they are
 * titles of the library, and their rewrite fails as a note with broken YAML does.
 */
const BROKEN = ["Movie/Smoke Broken A", "Movie/Smoke Broken B"];
const brokenNote = (name) => `---\nName: ${name}\nStatus: Watching\n---x\n---\n\nBroken properties for the rewrite step.\n`;

/** Keeps every notice from now on, for `notices()`. */
const watchNotices = () =>
    evalJs(`(() => {
    window.__hoardSmokeNotices = [];
    window.__hoardSmokeObserver?.disconnect();
    window.__hoardSmokeObserver = new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) {
            if (!(n instanceof HTMLElement)) continue;
            window.__hoardSmokeNotices.push(...(n.matches('.notice') ? [n] : n.querySelectorAll('.notice')));
        }
    });
    window.__hoardSmokeObserver.observe(document.body, { childList: true, subtree: true });
    return 'ok';
})()`);

/** True once a notice with one of `labels` was shown since `watchNotices`, even if it has faded out by now. */
const noticeSeen = (labels) =>
    evalJs(`String((window.__hoardSmokeNotices ?? []).some((n) => ${JSON.stringify(labels)}.some((l) => n.textContent.includes(l))))`) === "true";

/** The texts of the notices since `watchNotices`, without the progress notice. */
const notices = (progress) =>
    JSON.parse(evalJs(`(() => {
    window.__hoardSmokeObserver?.disconnect();
    const texts = (window.__hoardSmokeNotices ?? []).map((n) => n.textContent.trim());
    return JSON.stringify(texts.filter((t) => !${JSON.stringify(progress)}.some((p) => t.startsWith(p))));
})()`));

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
        for (const id of BROKEN) await writeNote(id, brokenNote(id.slice(id.indexOf("/") + 1)));
        await sleep(500);
        const seeded = snapshot();
        await openSettings();
        await until("rewrite row", markButton);
        await click("[data-hoard-smoke='rewrite']");
        await waitForSelector(".modal .hoard-confirm__body");
        const body = evalJs("document.querySelector('.modal .hoard-confirm__body').textContent");
        const titles = ALL_TITLES + ALL_COMICS + BROKEN.length;
        assert(new RegExp(`\\b${titles}\\b`).test(body), `the question counts ${titles} notes (${body})`);
        ctx.shot("confirm");
        watchNotices();
        await click(".modal .hoard-confirm__body ~ .modal-button-container .mod-warning");
        await until("done notice", () => {
            renderFrame(); // a window that paints no frames delivers the click only once one is rendered
            return noticeSeen(DONE);
        }, 30000);
        await sleep(1000);
        ctx.shot("done");
        const shown = notices(PROGRESS);
        assert(shown.length === 1, `exactly one notice besides the progress (${JSON.stringify(shown)})`);
        assert(/\b2 (failed|fehlgeschlagen)\b/.test(shown[0]) && BROKEN.every((id) => shown[0].includes(id.slice(id.indexOf("/") + 1))), `the notice names both broken notes (${shown[0]})`);
        check(ctx, seeded);
    } finally {
        evalJs("(app.setting.close(), 'ok')");
        await until("settings closed", () => gone(".modal-container, .modal-bg"));
        await closeModals();
        await restore(before);
    }
}

export const rewriteAllStep = { name: "rewriteAll", run };
