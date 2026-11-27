// Port of test/e2e/steps/collection.mjs: the footer of a film's detail view has the collection button. Without a TMDB key
// it looks disabled, and a click says why in a notice instead of opening the dialog. With a key, The Matrix knows its
// collection: the button counts the missing parts, the dialog lists every part, and a picked missing part is added as a
// new film note. No cleanup: every variant has its own copy of the vault.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, hasKey, noticeShown, openDetail } from "../entries.mjs";
import { shot, skipped, sleep, until, vaultPath } from "../support.mjs";
import { click, count, waitForSelector } from "../ui.mjs";

const STEP = "collection";
const ID = "Movie/The Matrix";
const BUTTON = `${DETAIL} .hoard-collection-button`;
const DIALOG = ".modal .hoard-collection";
/** detail.collection.noKey in English and German. */
const NO_KEY = ["Collections need a TMDB key", "Filmreihen brauchen einen TMDB-Key"];

const films = () => readdirSync(join(vaultPath(), "Hoard", "Movie")).filter((f) => f.endsWith(".md"));

async function withoutKey() {
    await waitForSelector(`${BUTTON}[aria-disabled='true']`);
    await shot(STEP, "disabled");
    await click(BUTTON);
    await until("notice about the TMDB key", () => noticeShown(NO_KEY));
    expect(await count(DIALOG)).toBe(0);
    await shot(STEP, "notice");
    skipped(STEP, "collection dialog");
}

async function withKey() {
    await waitForSelector(`${BUTTON}:not([aria-disabled])`, 40000);
    await click(BUTTON);
    await waitForSelector(DIALOG, 15000);
    await until("parts listed", async () => (await count(`${DIALOG} .hoard-collection__grid > *`)) >= 4);
    const missing = await count(`${DIALOG} .hoard-collection__part--missing`);
    const parts = await count(`${DIALOG} .hoard-collection__grid > *`);
    expect(missing).toBeGreaterThanOrEqual(1);
    // only The Matrix is in the library
    expect(missing).toBe(parts - 1);
    await sleep(500);
    await shot(STEP, "dialog");
    const before = films();
    await click(`${DIALOG} .hoard-collection__part--missing`);
    await click(`${DIALOG} .hoard-collection__add`);
    await until(
        "a part added as a film",
        () => films().filter((f) => !before.includes(f)).length === 1,
        30000,
    );
    await until("part no longer missing", async () => (await count(`${DIALOG} .hoard-collection__part--missing`)) === missing - 1, 15000);
    await shot(STEP, "added");
}

describe("collection", () => {
    it("the collection button explains a missing key, or lists the parts and adds a missing one", async () => {
        const tmdbKey = await hasKey("TMDB");
        await openDetail(ID);
        if (tmdbKey) await withKey();
        else await withoutKey();
    });
});
