// Step "rewriteAll": "Rewrite properties" in the settings asks with the number of notes, then
// rewrites every note. Afterwards no note's text below the properties changed and no Date Modified moved; in the note
// with a foreign property and unreadable values, the foreign property stays byte-identical and the unreadable Rating
// and Favorite keep their values. Two notes whose properties the reader takes but the writer cannot parse fail without
// a notice each: the run shows exactly one notice, which names both.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { openSettings, parseNote, readNote } from "../entries.mjs";
import { ALL_COMICS, ALL_TITLES, changedNotes, snapshot, writeNote } from "../library.mjs";
import { assert, failures, shot, sleep, until, variant } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "rewriteAll";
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
    browser.execute(() => {
        const w = window;
        w.__hoardSmokeNotices = [];
        w.__hoardSmokeObserver?.disconnect();
        w.__hoardSmokeObserver = new MutationObserver((records) => {
            for (const r of records)
                for (const n of r.addedNodes) {
                    if (!(n instanceof HTMLElement)) continue;
                    w.__hoardSmokeNotices.push(...(n.matches(".notice") ? [n] : n.querySelectorAll(".notice")));
                }
        });
        w.__hoardSmokeObserver.observe(window.document.body, { childList: true, subtree: true });
    });

/** True once a notice with one of `labels` was shown since `watchNotices`, even if it has faded out by now. */
const noticeSeen = (labels) => browser.execute((wanted) => (window.__hoardSmokeNotices ?? []).some((n) => wanted.some((l) => n.textContent.includes(l))), labels);

/** The texts of the notices since `watchNotices`, without the progress notice. */
const notices = (progress) =>
    browser.execute((skip) => {
        const w = window;
        w.__hoardSmokeObserver?.disconnect();
        const texts = (w.__hoardSmokeNotices ?? []).map((n) => n.textContent.trim());
        return texts.filter((t) => !skip.some((p) => t.startsWith(p)));
    }, progress);

const unquote = (v) => v?.replace(/^(["'])(.*)\1$/, "$2");
const bodyOf = (text) => parseNote(text).body;
const dateModified = (text) => /^Date Modified:(.*)$/m.exec(text)?.[1].trim() ?? null;

/** Marks the button of the rewrite row. */
const markButton = () =>
    browser.execute((row) => {
        const name = [...window.document.querySelectorAll(".setting-item .setting-item-name")].find((el) => row.includes(el.textContent.trim()));
        const btn = name?.closest(".setting-item")?.querySelector(".setting-item-control button");
        if (!btn) return false;
        btn.setAttribute("data-hoard-smoke", "rewrite");
        return true;
    }, ROW);

function check(before) {
    const f = failures();
    const after = snapshot();
    const changed = changedNotes(before, after);
    for (const id of changed) {
        const [a, b] = [before.get(id), after.get(id)];
        if (b === undefined) f.fail(`${id} is gone`);
        else if (bodyOf(a) !== bodyOf(b)) f.fail(`${id}: note text changed`);
        // a note without one gets the empty property, as every note has it; a stamp would be a value
        else if (dateModified(a) !== dateModified(b) && !(dateModified(a) === null && /^(""|)$/.test(dateModified(b)))) f.fail(`${id}: Date Modified ${dateModified(a)} → ${dateModified(b)}`);
    }
    const note = readNote(ID);
    const raw = before.get(ID);
    assert(/^Mood: rainy$/m.test(note.text), `${ID}: foreign property kept as "Mood: rainy"`);
    if (unquote(note.props.get("Rating")) !== "oops") f.fail(`${ID}: Rating is ${note.props.get("Rating")}`);
    if (unquote(note.props.get("Favorite")) !== "yes") f.fail(`${ID}: Favorite is ${note.props.get("Favorite")}`);
    assert(bodyOf(note.text) === bodyOf(raw), `${ID}: note text changed`);
    console.log(`rewriteAll (${variant()}): ${changed.length} notes rewritten with changes`);
    f.check();
}

describe(STEP, () => {
    /** Every note after the broken two were added, before the rewrite. */
    let seeded;
    /** The notices of the run, without the progress one. */
    let shown;

    it("asks with the number of notes", async () => {
        for (const id of BROKEN) await writeNote(id, brokenNote(id.slice(id.indexOf("/") + 1)));
        await sleep(500);
        seeded = snapshot();
        await openSettings();
        await until("rewrite row", markButton);
        await click("[data-hoard-smoke='rewrite']");
        await waitForSelector(".modal .hoard-confirm__body");
        const body = await browser.execute(() => window.document.querySelector(".modal .hoard-confirm__body").textContent);
        const titles = ALL_TITLES + ALL_COMICS + BROKEN.length;
        assert(new RegExp(`\\b${titles}\\b`).test(body), `the question counts ${titles} notes (${body})`);
        await shot(STEP, "confirm");
    });

    it("rewrites with exactly one notice naming both broken notes", async () => {
        await watchNotices();
        await click(".modal .hoard-confirm__body ~ .modal-button-container .mod-warning");
        await until("done notice", () => noticeSeen(DONE), 30000);
        await sleep(1000);
        await shot(STEP, "done");
        shown = await notices(PROGRESS);
        assert(shown.length === 1, `exactly one notice besides the progress (${JSON.stringify(shown)})`);
        assert(
            /\b2 (failed|fehlgeschlagen)\b/.test(shown[0]) && BROKEN.every((id) => shown[0].includes(id.slice(id.indexOf("/") + 1))),
            `the notice names both broken notes (${shown[0]})`,
        );
    });

    it("keeps the text, Date Modified and the foreign and unreadable values", () => {
        check(seeded);
        expect(shown).toHaveLength(1);
    });
});
