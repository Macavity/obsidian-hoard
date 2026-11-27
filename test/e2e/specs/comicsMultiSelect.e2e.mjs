// Step "comicsMultiSelect": "Select" starts the selection mode on the Comics tab; two cards (a comic still to read and
// one being read) are picked. "Status…" → Completed goes through the same rule as a single change: both notes then differ
// from before in exactly Status, Last Read and Date Modified (progress and finish date stay), their text stays, and no
// other note changes.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, count, parseNote, readNote } from "../entries.mjs";
import { gridCard, openComics, ownChanges, pickOption, showActions, snapshot } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "comicsMultiSelect";
const PICKED = ["Comics/Hand Tracked", "Comics/Ember Road"];

const selected = (id) => browser.execute((sel) => !!window.document.querySelector(sel)?.classList.contains("is-selected"), `.hoard-card-grid > [data-id='${id}']`);

describe(STEP, () => {
    /** Every note before the spec. */
    let before;

    it("two comics are picked in the selection mode", async () => {
        before = snapshot();
        expect(PICKED.every((id) => !before.get(id).includes("Status: Completed"))).toBe(true);
        await openComics();
        await showActions();
        await click(".hoard-list__select");
        for (const id of PICKED) {
            await click(await gridCard(id));
            await until(`${id} selected`, () => selected(id));
        }
        await showActions();
        await waitForSelector(".hoard-action-bar");
        await sleep(300);
        await shot(STEP, "selected");
    });

    it("Status → Completed changes exactly Status, Last Read and Date Modified of both", async () => {
        await pickOption(".hoard-action-bar__status", "Completed");
        await until("both completed on disk", () => PICKED.every((id) => readNote(id).props.get("Status") === "Completed"), 15000);
        await sleep(500);
        // ownChanges leaves out the notes the plugin fills from its sources by itself (Frieren)
        expect(ownChanges(before, snapshot())).toEqual([...PICKED].sort());
        for (const id of PICKED) {
            const was = parseNote(before.get(id));
            const now = readNote(id);
            expect(changedKeys(was.props, now.props)).toEqual(["Date Modified", "Last Read", "Status"]);
            expect(now.body).toBe(was.body);
            // a status picked by hand does not move the progress
            expect(now.props.get("Progress")).toBe(was.props.get("Progress"));
        }
        // the selection stays after the status
        expect(await count(".hoard-list__shelves .is-selected")).toBeGreaterThan(0);
        await shot(STEP, "status-set");
    });
});
