// Step "comicsMultiSelect": "Select" starts the selection mode on the Comics tab; two cards (a comic still to read and
// one being read) are picked. "Status…" → Completed goes through the same rule as a single change: both notes then differ
// from before in exactly Status, Last Read and Date Modified (progress and finish date stay), their text stays, and no
// other note changes. All notes are put back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { changedKeys, count, parseNote, readNote, sleep, until } from "../entries.mjs";
import { changedNotes, gridCard, openComics, pickOption, resetListState, restore, showActions, snapshot } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const PICKED = ["Comics/Hand Tracked", "Comics/Ember Road"];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const selected = (id) => evalJs(`String(document.querySelector(${JSON.stringify(`.hoard-card-grid > [data-id='${id}']`)})?.classList.contains('is-selected'))`) === "true";

async function pick(ctx) {
    await showActions(ctx);
    await click(".hoard-list__select");
    for (const id of PICKED) {
        await click(await gridCard(id));
        await until(`${id} selected`, () => selected(id));
    }
    await showActions(ctx);
    await waitForSelector(".hoard-action-bar");
    await sleep(300);
    ctx.shot("selected");
}

async function setCompleted(ctx, before) {
    pickOption(".hoard-action-bar__status", "Completed");
    await until("both completed on disk", () => PICKED.every((id) => readNote(id).props.get("Status") === "Completed"), 15000);
    await sleep(500);
    const changed = changedNotes(before, snapshot());
    assert(same(changed, [...PICKED].sort()), `notes changed by the status: ${changed.join(", ")}`);
    for (const id of PICKED) {
        const was = parseNote(before.get(id));
        const now = readNote(id);
        const keys = changedKeys(was.props, now.props);
        assert(same(keys, ["Date Modified", "Last Read", "Status"]), `${id} changed in ${keys.join(", ")}`);
        assert(now.body === was.body, `${id}: the note text changed`);
        assert(now.props.get("Progress") === was.props.get("Progress"), `${id}: a status picked by hand moved the progress`);
    }
    assert(count(".hoard-list__shelves .is-selected") > 0, "the selection stays after the status");
    ctx.shot("status-set");
}

async function run(ctx) {
    const before = snapshot();
    assert(PICKED.every((id) => !before.get(id).includes("Status: Completed")), "both comics start without Completed");
    try {
        await openComics();
        await pick(ctx);
        await setCompleted(ctx, before);
    } finally {
        await closeModals();
        await restore(before);
        await resetListState();
    }
}

export const comicsMultiSelectStep = { name: "comicsMultiSelect", run };
