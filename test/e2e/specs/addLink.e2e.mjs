// Step "addLink": an IMDb link pasted into the add dialog is looked up at the live source and opens step 2 directly,
// prefilled with the title and the type. Nothing is added. Link parsing, the other link kinds, the hint, "Back" and the
// missing-key message are unit-tested (titleLink, watchlistAddProvider, AddWizardModal, AddHitForm).
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { openPanel } from "../entries.mjs";
import { shot, until } from "../support.mjs";
import { click, press, type, waitForSelector } from "../ui.mjs";

const STEP = "addLink";
const WIZARD = ".modal .hoard-add-wizard";
const QUERY = `${WIZARD} .hoard-add-wizard__query`;
const FORM = `${WIZARD} .hoard-add-wizard__form .hoard-form`;

const field = (labels) =>
    browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", labels.map((l) => `${FORM} [aria-label='${l}']`).join(", "));

describe(STEP, () => {
    it("an IMDb link opens step 2 prefilled from the live source", async () => {
        await openPanel();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        await click(QUERY);
        await type("https://www.imdb.com/title/tt0133093/");
        await press("Enter");
        await waitForSelector(FORM, 30000);
        await until("title The Matrix", async () => (await field(["Title", "Titel"])) === "The Matrix", 5000);
        expect(await field(["Type", "Typ"])).toBe("Movie");
        await shot(STEP, "imdb");
    });
});
