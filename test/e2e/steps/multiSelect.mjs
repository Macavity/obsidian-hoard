// Step "multiSelect": "Select" starts the selection mode. The box on the "Anime" header of By type selects its three
// titles, and a title is marked in every shelf it stands in. "Status…" → Completed goes through the writer: the one
// anime not yet completed changes in exactly Status, Last Watched and Date Modified, the two completed ones stay
// byte-identical. A search that leaves one of the three in view shows the warning about the two hidden ones, and the
// delete question names them; it is declined and the warning leaves with the search. "None" empties the selection; one card picked in a strip and deleted (after the question) moves its
// note to the vault's trash. All notes are put back at the end.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { assert, evalJs, VAULT_PATH } from "../../../scripts/lib/cli.mjs";
import { changedKeys, count, fileOf, gone, parseNote, readNote, sleep, until } from "../entries.mjs";
import { changedNotes, ownChanges, emptyTrashOf, openLibrary, pickOption, resetListState, restore, search, showActions, showSearch, snapshot, untilCount } from "../library.mjs";
import { click, closeModals, renderFrame, waitForSelector } from "../ui.mjs";

const ANIME = ["Anime/Cowboy Bebop", "Anime/Frieren", "Anime/Rewatch Club"];
const OPEN = "Anime/Rewatch Club";
const DOOMED = "Movie/Fresh Release";
const DOOMED_CARD = `[data-shelf='recentlyReleased'] .hoard-shelf__strip > [data-id='${DOOMED}']`;
const TRASHED = join(VAULT_PATH, ".trash", "Fresh Release.md");
const WARNING = ".hoard-list__hidden-selected";
const warningText = () => evalJs(`document.querySelector('${WARNING}')?.textContent ?? ''`);

/** Marks the select box on the header "Anime (3)" of By type. */
const markAnimeBox = () =>
    evalJs(`(() => {
    const header = [...document.querySelectorAll("[data-shelf='byType'] .hoard-shelf__header")].find((h) => h.querySelector('.hoard-shelf__label')?.textContent.trim() === 'Anime');
    const box = header?.querySelector('.hoard-shelf__select');
    if (!box) return 'false';
    box.setAttribute('data-hoard-smoke', 'anime-box');
    return 'true';
})()`) === "true";

/** Every card of `id` in view, in strips and grids, and whether it is marked selected. */
const marks = (id) => JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll("[data-id='${id}']")].map((c) => c.classList.contains('is-selected')))`));

async function selectAnime(ctx) {
    await showActions(ctx);
    await click(".hoard-list__select");
    await until("box on the Anime header", markAnimeBox);
    await click("[data-hoard-smoke='anime-box']");
    await until("Anime box ticked", () => evalJs("document.querySelector(\"[data-shelf='byType'] .hoard-shelf__select.is-all\")?.getAttribute('aria-pressed') ?? ''") === "true");
    const shown = marks(OPEN);
    assert(shown.length >= 2 && shown.every(Boolean), `${OPEN} marked in every shelf (${JSON.stringify(shown)})`);
    await showActions(ctx);
    await waitForSelector(".hoard-action-bar");
    await sleep(300);
    ctx.shot("selected");
}

async function setCompleted(ctx, before) {
    pickOption(".hoard-action-bar__status", "Completed");
    await until(`${OPEN} completed on disk`, () => readNote(OPEN).props.get("Status") === "Completed", 15000);
    await sleep(500);
    const changed = changedNotes(new Map(ANIME.map((id) => [id, before.get(id)])), new Map(ANIME.map((id) => [id, readNote(id).text])));
    assert(JSON.stringify(changed) === JSON.stringify([OPEN]), `notes changed by the status: ${changed.join(", ")}`);
    const was = parseNote(before.get(OPEN));
    const keys = changedKeys(was.props, readNote(OPEN).props);
    assert(JSON.stringify(keys) === JSON.stringify(["Date Modified", "Last Watched", "Status"]), `${OPEN} changed in ${keys.join(", ")}`);
    assert(readNote(OPEN).body === was.body, `${OPEN}: the note text changed`);
    assert(count(".hoard-list__shelves .is-selected") > 0, "the selection stays after the status");
    ctx.shot("status-set");
}

/** "Frieren" leaves one of the three selected anime in view: the other two are announced and named in the question. */
async function hiddenWarning(ctx) {
    assert(warningText() === "", `no warning before the search (${warningText()})`);
    await showSearch(ctx);
    await search("Frieren");
    await untilCount(1, "only Frieren in view");
    await until("warning about hidden titles", () => /^2\b/.test(warningText()));
    assert(evalJs(`document.querySelector('${WARNING}').getAttribute('role')`) === "status", "the warning is a status");
    const box = JSON.parse(evalJs(`JSON.stringify((() => { const b = document.querySelector('${WARNING}').getBoundingClientRect(); return { h: b.height, w: b.width }; })())`));
    assert(box.h > 0 && box.w > 0, `the warning is shown (${JSON.stringify(box)})`);
    ctx.shot("hidden-warning");
    await showActions(ctx);
    await click(".hoard-action-bar__delete");
    await waitForSelector(".modal .hoard-confirm__body");
    const question = evalJs("document.querySelector('.modal .hoard-confirm__body').textContent");
    assert(/\b3\b/.test(question) && /\(2 (of them hidden|davon ausgeblendet)\)/.test(question), `the question names the hidden ones (${question})`);
    ctx.shot("confirm-hidden");
    await click(".modal .modal-button-container button:not(.mod-warning)");
    await until("question closed", () => gone(".modal .hoard-confirm__body"));
    await showSearch(ctx);
    await click(".hoard-search__clear");
    await until("warning gone with the search", () => warningText() === "");
    assert(count(".hoard-list__shelves .is-selected") > 0, "the selection stays after the declined question");
}

async function deleteOne(ctx) {
    await showActions(ctx);
    await click(".hoard-list__select-all"); // "None" while something is selected
    await until("selection empty", () => count(".hoard-list__shelves .is-selected") === 0);
    await click(DOOMED_CARD);
    await until(`${DOOMED} selected`, () => evalJs(`String(document.querySelector("${DOOMED_CARD}")?.classList.contains('is-selected'))`) === "true");
    await showActions(ctx);
    await click(".hoard-action-bar__delete");
    await waitForSelector(".modal .hoard-confirm__body");
    ctx.shot("confirm");
    await click(".modal .modal-button-container .mod-warning");
    await until(`${DOOMED} gone from the vault`, () => {
        renderFrame(); // a window that paints no frames delivers the click only once one is rendered
        return !existsSync(fileOf(DOOMED));
    }, 15000);
    assert(evalJs("app.vault.getConfig('trashOption')") === "local", "the test vault trashes into .trash (app.json)");
    await until("note in the vault's trash", () => existsSync(TRASHED));
    await until("card gone", () => count(`[data-id='${DOOMED}']`) === 0);
    assert(count(".hoard-list__select") === 1, "the selection mode stays after delete");
    ctx.shot("deleted");
}

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        await selectAnime(ctx);
        await setCompleted(ctx, before);
        await hiddenWarning(ctx);
        await deleteOne(ctx);
        const changed = ownChanges(before, snapshot());
        if (JSON.stringify(changed) !== JSON.stringify([OPEN, DOOMED].sort())) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await restore(before);
        emptyTrashOf(["Fresh Release.md"]);
        await resetListState();
    }
}

export const multiSelectStep = { name: "multiSelect", run };
