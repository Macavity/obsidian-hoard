// Step "comicsChapters": the detail view of a chapter-mode comic with an unknown total (57 chapters read). A total typed
// into the plain field changes exactly Total Chapters, Progress and Date Modified. With "Set finish date automatically"
// on (the step flips it, the base is put back at the end), "+1" up to the total completes it:
// Status Completed, Date Finished today, Last Read stamped, nothing else. "−1" opens it again: Status Reading, the finish
// date gone, Last Read as it was. The text below the properties stays. The note is written back at the end.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, changedKeys, readNote, until } from "../entries.mjs";
import { daysAgo, finishDateOn, openComicDetail, resetListState, restoreBase, restore, snapshot } from "../library.mjs";
import { click, closeModals, press, typeInto } from "../ui.mjs";

const ID = "Comics/Endless Tide";
const PLUS = `${DETAIL} [data-action='chapter-plus']`;
const MINUS = `${DETAIL} [data-action='chapter-minus']`;
const TOTAL = `${DETAIL} [data-field='total-chapters']`;
const READ = `${DETAIL} [data-field='chapters-read']`;
const STATUS = `${DETAIL} .hoard-detail__status`;
const COMPLETED = ["Completed", "Abgeschlossen"];
const READING = ["Am Lesen", "Reading"];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const value = (selector) => evalJs(`document.querySelector(${JSON.stringify(selector)})?.value ?? ''`);
const pill = () => evalJs(`document.querySelector(${JSON.stringify(STATUS)})?.textContent.trim() ?? ''`);

/** The note differs from `was` in exactly `keys`, its text is as it was. */
function expectChanges(was, keys, what) {
    const now = readNote(ID);
    const changed = changedKeys(was.props, now.props);
    assert(same(changed, keys), `${what}: changed properties ${changed.join(", ")} (expected ${keys.join(", ")})`);
    assert(now.body === was.body, `${what}: note text changed`);
    return now;
}

async function typeTotal(ctx, was) {
    await typeInto(TOTAL, "58", { replace: true });
    await press("Enter");
    await until("Total Chapters: 58 on disk", () => readNote(ID).props.get("Total Chapters") === "58", 15000);
    const now = expectChanges(was, ["Date Modified", "Progress", "Total Chapters"], "total typed");
    assert(now.props.get("Progress") === "98" && now.props.get("Status") === "Reading", `Progress ${now.props.get("Progress")}, Status ${now.props.get("Status")}`);
    ctx.shot("total");
    return now;
}

async function complete(ctx, was) {
    await click(PLUS);
    await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
    const now = expectChanges(was, ["Chapters Read", "Date Finished", "Date Modified", "Last Read", "Progress", "Status"], "+1 to the total");
    assert(now.props.get("Chapters Read") === "58" && now.props.get("Progress") === "100", `Chapters Read ${now.props.get("Chapters Read")}, Progress ${now.props.get("Progress")}`);
    assert(now.props.get("Date Finished") === daysAgo(0), `Date Finished ${now.props.get("Date Finished")}`);
    assert(now.props.get("Last Read") !== was.props.get("Last Read") && now.props.get("Last Read") !== "", `Last Read ${now.props.get("Last Read")}`);
    await until("the status pill says Completed", () => COMPLETED.includes(pill()));
    assert(value(READ) === "58", `chapters field ${value(READ)}`);
    ctx.shot("completed");
    return now;
}

async function reopen(ctx, was) {
    await click(MINUS);
    await until("Status: Reading on disk", () => readNote(ID).props.get("Status") === "Reading", 15000);
    const now = expectChanges(was, ["Chapters Read", "Date Finished", "Date Modified", "Progress", "Status"], "−1 below the total");
    assert(now.props.get("Chapters Read") === "57" && now.props.get("Date Finished") === "", `Chapters Read ${now.props.get("Chapters Read")}, Date Finished ${JSON.stringify(now.props.get("Date Finished"))}`);
    assert(now.props.get("Last Read") === was.props.get("Last Read"), "taking a chapter back keeps Last Read");
    await until("the status pill says Reading", () => READING.includes(pill()));
    ctx.shot("reopened");
}

async function run(ctx) {
    const all = snapshot();
    let base = null;
    const before = readNote(ID);
    assert(before.props.get("Chapters Read") === "57" && before.props.get("Total Chapters") === "0" && before.props.get("Status") === "Reading", `${ID} starts at 57 chapters, no total, Reading`);
    try {
        base = await finishDateOn();
        await openComicDetail(ID);
        ctx.shot("open");
        assert(value(TOTAL) === "" && value(READ) === "57", `unknown total shows empty (${value(TOTAL)}), 57 read (${value(READ)})`);
        const withTotal = await typeTotal(ctx, before);
        const completed = await complete(ctx, withTotal);
        await reopen(ctx, completed);
    } finally {
        // closing first: the view writes what it still holds before the note is put back
        await closeModals();
        await restore(all);
        if (base !== null) restoreBase(base);
        await resetListState();
    }
}

export const comicsChaptersStep = { name: "comicsChapters", run };
