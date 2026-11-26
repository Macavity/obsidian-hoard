// Step "comicsVolumes": the detail view of a volume-mode comic (three released volumes, two read, a fourth that releases
// in 2099). The future volume is shown as upcoming and cannot be ticked: a click leaves the note byte-identical. Ticking
// the third volume reads every released one and completes the comic (Status Completed, Date Finished today, Last Read
// stamped, Volumes Read and Progress follow); the future volume stays unread and uncounted. "None" reopens it, "All"
// completes it again without ever ticking the future volume. "Set finish date automatically" is on for the step (the base
// is put back). The text below the properties stays. Written back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, changedKeys, readNote, sleep, until } from "../entries.mjs";
import { daysAgo, finishDateOn, openComicDetail, resetListState, restoreBase, restore, snapshot } from "../library.mjs";
import { click, closeModals } from "../ui.mjs";

const ID = "Comics/Paper Lanterns";
const CELL = (n) => `${DETAIL} .hoard-volume-grid__cell:nth-child(${n})`;
const ALL = `${DETAIL} [data-action='volumes-all']`;
const NONE = `${DETAIL} [data-action='volumes-none']`;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The `Read` flag of each volume in the nested `Volumes` list. */
const flags = (raw) =>
    (raw ?? "")
        .split(/\n\s*- /)
        .slice(1)
        .map((block) => /Read:\s*(true|false)/.exec(block)?.[1] ?? "?");

/** The state of cell `n` as classes and the disabled flag. */
const cell = (n) => JSON.parse(evalJs(`JSON.stringify((() => { const c = document.querySelector(${JSON.stringify(CELL(n))}); return c ? { read: c.classList.contains('is-read'), upcoming: c.classList.contains('is-upcoming'), disabled: c.disabled } : null; })())`));

/** The note differs from `was` in exactly `keys` and the volumes read are `read`; its text and the future volume's date stay. */
function expectNote(was, keys, read, what) {
    const now = readNote(ID);
    const changed = changedKeys(was.props, now.props);
    assert(same(changed, keys), `${what}: changed properties ${changed.join(", ")} (expected ${keys.join(", ")})`);
    assert(same(flags(now.props.get("Volumes")), read), `${what}: volumes read ${flags(now.props.get("Volumes")).join(",")}`);
    assert(now.props.get("Volumes").includes("2099-01-01"), `${what}: the future volume lost its release date`);
    assert(now.body === was.body, `${what}: note text changed`);
    return now;
}

async function futureVolume(ctx, before) {
    const grid = [1, 2, 3, 4].map(cell);
    assert(same(grid.map((c) => c?.read), [true, true, false, false]), `volumes read in the grid: ${JSON.stringify(grid)}`);
    assert(grid[3]?.upcoming && grid[3].disabled, `Volume 4 is upcoming and disabled (${JSON.stringify(grid[3])})`);
    ctx.shot("open");
    await click(CELL(4));
    await sleep(1000);
    assert(readNote(ID).text === before.text, "a click on the future volume changed the note");
    assert(!cell(4)?.read, "the future volume got ticked");
}

async function completeByLastVolume(ctx, was) {
    await click(CELL(3));
    await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
    const now = expectNote(was, ["Date Finished", "Date Modified", "Last Read", "Progress", "Status", "Volumes", "Volumes Read"], ["true", "true", "true", "false"], "third volume ticked");
    assert(now.props.get("Volumes Read") === "3" && now.props.get("Total Volumes") === "3" && now.props.get("Progress") === "100", `Volumes Read ${now.props.get("Volumes Read")}, Progress ${now.props.get("Progress")}`);
    assert(now.props.get("Date Finished") === daysAgo(0), `Date Finished ${now.props.get("Date Finished")}`);
    assert(now.props.get("Last Read") !== was.props.get("Last Read"), "Last Read stamped");
    ctx.shot("completed");
    return now;
}

async function clearAll(ctx, was) {
    await click(NONE);
    await until("Status: Reading on disk", () => readNote(ID).props.get("Status") === "Reading", 15000);
    const now = expectNote(was, ["Date Finished", "Date Modified", "Progress", "Status", "Volumes", "Volumes Read"], ["false", "false", "false", "false"], "none");
    assert(now.props.get("Volumes Read") === "0" && now.props.get("Progress") === "0" && now.props.get("Date Finished") === "", `Volumes Read ${now.props.get("Volumes Read")}, Progress ${now.props.get("Progress")}`);
    assert(now.props.get("Last Read") === was.props.get("Last Read"), "taking volumes back keeps Last Read");
    ctx.shot("none");
    return now;
}

async function fillAll(ctx, was) {
    await click(ALL);
    await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
    const now = expectNote(was, ["Date Finished", "Date Modified", "Last Read", "Progress", "Status", "Volumes", "Volumes Read"], ["true", "true", "true", "false"], "all");
    assert(now.props.get("Date Finished") === daysAgo(0), `Date Finished ${now.props.get("Date Finished")}`);
    assert(!cell(4)?.read && cell(4)?.upcoming, "\"All\" left the future volume unread and upcoming");
    ctx.shot("all");
}

async function run(ctx) {
    const all = snapshot();
    const before = readNote(ID);
    assert(same(flags(before.props.get("Volumes")), ["true", "true", "false", "false"]) && before.props.get("Status") === "Reading", `${ID} starts with two of four volumes read`);
    let base = null;
    try {
        base = await finishDateOn();
        await openComicDetail(ID);
        await futureVolume(ctx, before);
        const completed = await completeByLastVolume(ctx, before);
        const cleared = await clearAll(ctx, completed);
        await fillAll(ctx, cleared);
    } finally {
        // closing first: the view writes what it still holds before the note is put back
        await closeModals();
        await restore(all);
        if (base !== null) restoreBase(base);
        await resetListState();
    }
}

export const comicsVolumesStep = { name: "comicsVolumes", run };
