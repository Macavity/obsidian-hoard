// Step "missingTotals": the settings tab has "Fetch missing source data" under Maintenance. A click asks with the number of
// titles with missing data the sources may still fill, or says there is nothing to fetch; the spec cancels, so no note changes.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { mark, markSourceRow, openSettings } from "../entries.mjs";
import { changedNotes, snapshot } from "../library.mjs";
import { shot, until } from "../support.mjs";
import { click, count, texts } from "../ui.mjs";

const STEP = "missingTotals";
const ROW = ["Fetch missing source data", "Fehlende Quelldaten abrufen"];
const NOTHING = ["nothing to fetch", "nichts abzurufen"];
const CANCEL = ["Cancel", "Abbrechen"];
const row = "[data-hoard-smoke='row-missingTotals']";

/** True once a notice with one of `labels` is on screen. */
const noticeShown = (labels) => browser.execute((wanted) => [...window.document.querySelectorAll(".notice")].some((n) => wanted.some((l) => n.textContent.includes(l))), labels);

describe(STEP, () => {
    it("shows the row under Maintenance", async () => {
        await openSettings();
        await until(`row ${ROW[0]}`, () => markSourceRow(ROW, "row-missingTotals"));
        await browser.execute((sel) => window.document.querySelector(sel).scrollIntoView({ block: "center" }), row);
        await shot(STEP, "row");
    });

    it("asks with the number of titles, or says there is nothing to fetch; Cancel changes no note", async () => {
        const before = snapshot();
        await click(`${row} button`);
        await until("question or notice", async () => (await count(".modal-container")) === 2 || (await noticeShown(NOTHING)));
        if ((await count(".modal-container")) === 2) {
            const body = (await texts(".modal-container:last-child .modal-content")).join(" ");
            expect(body).toMatch(/\d+/);
            await shot(STEP, "question");
            await until("cancel button", () => mark(".modal-container:last-child button", CANCEL, "cancel"));
            await click("[data-hoard-smoke='cancel']");
            await until("question closed", async () => (await count(".modal-container")) === 1);
        }
        expect(changedNotes(before, snapshot())).toEqual([]);
    });
});
