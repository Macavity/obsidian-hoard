// Port of test/e2e/steps/addLink.mjs: a link pasted into the add dialog skips the search. An IMDb link and a MAL link
// open step 2 directly, prefilled with the title and the type (both titles are in the test vault, so a hint says so);
// "Back" returns to the search. Without a TMDB key, a TMDB link tells the user so and opens nothing. Nothing is added.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { count, hasKey, openPanel } from "../entries.mjs";
import { shot, skipped, until } from "../support.mjs";
import { click, press, type, waitForSelector } from "../ui.mjs";

const STEP = "addLink";
const WIZARD = ".modal .hoard-add-wizard";
const QUERY = `${WIZARD} .hoard-add-wizard__query`;
const FORM = `${WIZARD} .hoard-add-wizard__form .hoard-form`;
const STATUS = `${WIZARD} .hoard-add-wizard__status`;
const NO_TMDB_KEY = ["TMDB"];

async function paste(text) {
    await browser.execute((sel) => {
        window.document.querySelector(sel).value = "";
    }, QUERY);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

const field = (labels) =>
    browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", labels.map((l) => `${FORM} [aria-label='${l}']`).join(", "));

/** Pastes `link` and expects step 2 with `title` and `type`, no search sections in between. */
async function linkOpensForm(link, title, type, name) {
    await paste(link);
    await waitForSelector(FORM, 30000);
    await until(`title ${title}`, async () => (await field(["Title", "Titel"])) === title, 5000);
    expect(await field(["Type", "Typ"])).toBe(type);
    // a link is not searched as text
    expect(await count(`${WIZARD} .hoard-result-card`)).toBe(0);
    // step 2 says the title is already in the library
    expect(await count(`${WIZARD} .hoard-add-hint`)).toBe(1);
    await shot(STEP, name);
    await click(`${WIZARD} .hoard-add-wizard__back`);
    await waitForSelector(QUERY);
}

describe(STEP, () => {
    let tmdbKey;

    it("an IMDb link and a MAL link open step 2 prefilled; Back returns to the search", async () => {
        tmdbKey = await hasKey("TMDB");
        await openPanel();
        await click(".hoard-watchlist__add");
        await waitForSelector(QUERY);
        await linkOpensForm("https://www.imdb.com/title/tt0133093/", "The Matrix", "Movie", "imdb");
        await linkOpensForm("https://myanimelist.net/anime/1/Cowboy_Bebop", "Cowboy Bebop", "Anime", "mal");
    });

    it("a TMDB link without a TMDB key says so and opens nothing", async () => {
        if (tmdbKey) {
            skipped(STEP, "the TMDB link without a key is only checked on a device without one");
            return;
        }
        await paste("https://www.themoviedb.org/movie/603-the-matrix");
        await until(
            "status names the missing TMDB key",
            async () => {
                const text = await browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", STATUS);
                return NO_TMDB_KEY.some((w) => text.includes(w));
            },
            15000,
        );
        expect(await count(FORM)).toBe(0);
        await shot(STEP, "tmdb-no-key");
    });
});
