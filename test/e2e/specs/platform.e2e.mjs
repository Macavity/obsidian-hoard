// Step "platform": the Netflix switch in the settings tab puts Netflix into the watch platforms of Hoard.base. The edit
// form of a film then accepts Netflix as a Platform chip (only listed platforms can be picked); saved, the note holds
// `Platform` with Netflix, and the detail view shows it as a platform pill.
import { readFileSync } from "node:fs";
import { expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, baseFile, changedKeys, count, gone, listOf, markSourceRow, openDetail, openSettings, readNote, texts, untilInView } from "../entries.mjs";
import { shot, until } from "../support.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const STEP = "platform";
const ID = "Movie/Unseen";
const NAME = "Netflix";
const ROW = "[data-hoard-smoke='platform-toggle']";
const SWITCH = `${ROW} .checkbox-container`;
const FORM = ".modal .hoard-form";
/** The platform chips input by its accessible name, in English and German. */
const INPUT = ["Platform", "Plattform"].map((l) => `${FORM} .hoard-chips__input[aria-label='${l}']`).join(", ");

describe(STEP, () => {
    let before;

    it("the Netflix switch adds Netflix to the watch platforms in Hoard.base", async () => {
        before = readNote(ID);
        expect(before.props.has("Platform")).toBe(false);
        expect(readFileSync(baseFile(), "utf8")).not.toContain(NAME);
        await openSettings();
        await until("Netflix row", () => markSourceRow(NAME, "platform-toggle"));
        await untilInView(SWITCH);
        await shot(STEP, "settings");
        await click(SWITCH);
        await until("Netflix in Hoard.base", () => readFileSync(baseFile(), "utf8").includes(NAME), 15000);
        await shot(STEP, "settings-on");
        await closeModals();
    });

    it("the edit form takes Netflix as the Platform; the note changes in Platform and Date Modified only", async () => {
        await openDetail(ID);
        await click(`${DETAIL} .hoard-detail__footer .mod-cta`);
        await waitForSelector(FORM);
        await click(INPUT);
        await type(NAME);
        await press("Enter");
        await until("platform chip", async () => (await texts(`${FORM} .hoard-chips__chip-text`)).includes(NAME));
        await shot(STEP, "form");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("Platform on disk", () => listOf(readNote(ID).props.get("Platform")).includes(NAME));
        await until("edit form closed", () => gone(FORM));
        const after = readNote(ID);
        expect(listOf(after.props.get("Platform"))).toEqual([NAME]);
        expect(changedKeys(before.props, after.props)).toEqual(["Date Modified", "Platform"]);
        expect(after.body).toBe(before.body);
    });

    it("the detail view shows Netflix as a platform pill", async () => {
        await closeModals();
        await openDetail(ID);
        await until("platform pill", async () => (await texts(`${DETAIL} .hoard-detail__platform`)).includes(NAME));
        expect(await count(`${DETAIL} .hoard-detail__platform`)).toBe(1);
        await shot(STEP, "detail");
    });
});
