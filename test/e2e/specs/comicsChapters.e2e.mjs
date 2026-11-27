// Step "comicsChapters": the detail view of a chapter-mode comic with an unknown total (57 chapters read). A total typed
// into the plain field changes exactly Total Chapters, Progress and Date Modified. With "Set finish date automatically"
// on (the spec flips it), "+1" up to the total completes it:
// Status Completed, Date Finished today, Last Read stamped, nothing else. "−1" opens it again: Status Reading, the finish
// date gone, Last Read as it was. The text below the properties stays.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, DETAIL, readNote } from "../entries.mjs";
import { daysAgo, finishDateOn, openComicDetail } from "../library.mjs";
import { shot, until } from "../support.mjs";
import { click, press, typeInto } from "../ui.mjs";

const STEP = "comicsChapters";
const ID = "Comics/Endless Tide";
const PLUS = `${DETAIL} [data-action='chapter-plus']`;
const MINUS = `${DETAIL} [data-action='chapter-minus']`;
const TOTAL = `${DETAIL} [data-field='total-chapters']`;
const READ = `${DETAIL} [data-field='chapters-read']`;
const STATUS = `${DETAIL} .hoard-detail__status`;
const COMPLETED = ["Completed", "Abgeschlossen"];
const READING = ["Am Lesen", "Reading"];

const value = (selector) => browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", selector);
const pill = () => browser.execute((sel) => window.document.querySelector(sel)?.textContent.trim() ?? "", STATUS);

/** The note differs from `was` in exactly `keys`, its text is as it was. */
function expectChanges(was, keys) {
    const now = readNote(ID);
    expect(changedKeys(was.props, now.props)).toEqual(keys);
    expect(now.body).toBe(was.body);
    return now;
}

describe(STEP, () => {
    let before;
    let withTotal;
    let completed;

    it("opens the detail view of the comic with an unknown total", async () => {
        before = readNote(ID);
        expect(before.props.get("Chapters Read")).toBe("57");
        expect(before.props.get("Total Chapters")).toBe("0");
        expect(before.props.get("Status")).toBe("Reading");
        await finishDateOn();
        await openComicDetail(ID);
        await shot(STEP, "open");
        expect(await value(TOTAL)).toBe("");
        expect(await value(READ)).toBe("57");
    });

    it("a typed total changes exactly Total Chapters, Progress and Date Modified", async () => {
        await typeInto(TOTAL, "58", { replace: true });
        await press("Enter");
        await until("Total Chapters: 58 on disk", () => readNote(ID).props.get("Total Chapters") === "58", 15000);
        withTotal = expectChanges(before, ["Date Modified", "Progress", "Total Chapters"]);
        expect(withTotal.props.get("Progress")).toBe("98");
        expect(withTotal.props.get("Status")).toBe("Reading");
        await shot(STEP, "total");
    });

    it("+1 up to the total completes it", async () => {
        await click(PLUS);
        await until("Status: Completed on disk", () => readNote(ID).props.get("Status") === "Completed", 15000);
        completed = expectChanges(withTotal, ["Chapters Read", "Date Finished", "Date Modified", "Last Read", "Progress", "Status"]);
        expect(completed.props.get("Chapters Read")).toBe("58");
        expect(completed.props.get("Progress")).toBe("100");
        expect(completed.props.get("Date Finished")).toBe(daysAgo(0));
        expect(completed.props.get("Last Read")).not.toBe(withTotal.props.get("Last Read"));
        expect(completed.props.get("Last Read")).not.toBe("");
        await until("the status pill says Completed", async () => COMPLETED.includes(await pill()));
        expect(await value(READ)).toBe("58");
        await shot(STEP, "completed");
    });

    it("-1 opens it again and keeps Last Read", async () => {
        await click(MINUS);
        await until("Status: Reading on disk", () => readNote(ID).props.get("Status") === "Reading", 15000);
        const now = expectChanges(completed, ["Chapters Read", "Date Finished", "Date Modified", "Progress", "Status"]);
        expect(now.props.get("Chapters Read")).toBe("57");
        expect(now.props.get("Date Finished")).toBe("");
        // taking a chapter back keeps Last Read
        expect(now.props.get("Last Read")).toBe(completed.props.get("Last Read"));
        await until("the status pill says Reading", async () => READING.includes(await pill()));
        await shot(STEP, "reopened");
    });
});
