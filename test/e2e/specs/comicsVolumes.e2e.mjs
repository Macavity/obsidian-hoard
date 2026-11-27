// Step "comicsVolumes": the detail view of a volume-mode comic (three released volumes, two read, a fourth that releases
// in 2099). The future volume is shown as upcoming and cannot be ticked: a click leaves the note byte-identical. Ticking
// the third volume reads every released one and completes the comic (Status Completed, Date Finished today, Last Read
// stamped, Volumes Read and Progress follow); the future volume stays unread and uncounted. "None" reopens it, "All"
// completes it again without ever ticking the future volume. "Set finish date automatically" is on for the spec.
// The text below the properties stays.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, DETAIL, readNote } from "../entries.mjs";
import { daysAgo, finishDateOn, openComicDetail } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click } from "../ui.mjs";

const STEP = "comicsVolumes";
const ID = "Comics/Paper Lanterns";
const CELL = (n) => `${DETAIL} .hoard-volume-grid__cell:nth-child(${n})`;
const ALL = `${DETAIL} [data-action='volumes-all']`;
const NONE = `${DETAIL} [data-action='volumes-none']`;

/** The `Read` flag of each volume in the nested `Volumes` list. */
const flags = (raw) =>
    (raw ?? "")
        .split(/\n\s*- /)
        .slice(1)
        .map((block) => /Read:\s*(true|false)/.exec(block)?.[1] ?? "?");

/** The state of cell `n` as classes and the disabled flag, null without the cell. */
const cell = (n) =>
    browser.execute((sel) => {
        const c = window.document.querySelector(sel);
        return c ? { read: c.classList.contains("is-read"), upcoming: c.classList.contains("is-upcoming"), disabled: c.disabled } : null;
    }, CELL(n));

/** The note differs from `was` in exactly `keys` and the volumes read are `read`; its text and the future volume's date stay. */
function expectNote(was, keys, read) {
    const now = readNote(ID);
    expect(changedKeys(was.props, now.props)).toEqual(keys);
    expect(flags(now.props.get("Volumes"))).toEqual(read);
    expect(now.props.get("Volumes")).toContain("2099-01-01");
    expect(now.body).toBe(was.body);
    return now;
}

describe(STEP, () => {
    let before;
    let completed;
    let cleared;

    it("opens the detail view; the future volume is upcoming and cannot be ticked", async () => {
        before = readNote(ID);
        expect(flags(before.props.get("Volumes"))).toEqual(["true", "true", "false", "false"]);
        expect(before.props.get("Status")).toBe("Reading");
        await finishDateOn();
        await openComicDetail(ID);
        const grid = await Promise.all([1, 2, 3, 4].map(cell));
        expect(grid.map((c) => c?.read)).toEqual([true, true, false, false]);
        expect(grid[3]?.upcoming).toBe(true);
        expect(grid[3]?.disabled).toBe(true);
        await shot(STEP, "open");
        await click(CELL(4));
        await sleep(1000);
        expect(readNote(ID).text).toBe(before.text);
        expect((await cell(4))?.read).toBe(false);
    });

    it("ticking the third volume completes the comic", async () => {
        await click(CELL(3));
        await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
        completed = expectNote(before, ["Date Finished", "Date Modified", "Last Read", "Progress", "Status", "Volumes", "Volumes Read"], ["true", "true", "true", "false"]);
        expect(completed.props.get("Volumes Read")).toBe("3");
        expect(completed.props.get("Total Volumes")).toBe("3");
        expect(completed.props.get("Progress")).toBe("100");
        expect(completed.props.get("Date Finished")).toBe(daysAgo(0));
        expect(completed.props.get("Last Read")).not.toBe(before.props.get("Last Read"));
        await shot(STEP, "completed");
    });

    it("None reopens it and keeps Last Read", async () => {
        await click(NONE);
        await until("Status: Reading on disk", () => readNote(ID).props.get("Status") === "Reading", 15000);
        cleared = expectNote(completed, ["Date Finished", "Date Modified", "Progress", "Status", "Volumes", "Volumes Read"], ["false", "false", "false", "false"]);
        expect(cleared.props.get("Volumes Read")).toBe("0");
        expect(cleared.props.get("Progress")).toBe("0");
        expect(cleared.props.get("Date Finished")).toBe("");
        // taking volumes back keeps Last Read
        expect(cleared.props.get("Last Read")).toBe(completed.props.get("Last Read"));
        await shot(STEP, "none");
    });

    it("All completes it again without ticking the future volume", async () => {
        await click(ALL);
        await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
        const now = expectNote(cleared, ["Date Finished", "Date Modified", "Last Read", "Progress", "Status", "Volumes", "Volumes Read"], ["true", "true", "true", "false"]);
        expect(now.props.get("Date Finished")).toBe(daysAgo(0));
        const future = await cell(4);
        expect(future?.read).toBe(false);
        expect(future?.upcoming).toBe(true);
        await shot(STEP, "all");
    });
});
