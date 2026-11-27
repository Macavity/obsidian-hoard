// Step "comicsAddSearch": "+" on the Comics tab opens the add dialog with the comics' section on top. Like addSearch it asks
// the live sources (Tenrai and Wikidata need no key): a search for "Berserk" answers with a MyAnimeList hit; picking it
// opens step 2 prefilled, and adding it opens the detail view. The note in Comics/ has the MAL id, the category the
// source kind maps to and the text below the properties, and none of the data that stays in the device cache (publisher,
// source kind, author), which the detail view shows all the same. Like addLink, a pasted MyAnimeList manga link skips the
// search and opens step 2 with a hint that the comic is in the library already (nothing is added); a pasted Comic Vine
// link says the key is missing where the device holds none and is skipped where it does.
import { existsSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, count, fileOf, gone, hasKey, listOf, readNote } from "../entries.mjs";
import { openComics } from "../library.mjs";
import { shot, skipped, sleep, until } from "../support.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const STEP = "comicsAddSearch";
const WIZARD = ".modal .hoard-add-wizard";
const QUERY = `${WIZARD} .hoard-add-wizard__query`;
const SECTION = `${WIZARD} .hoard-result-sections__section[data-section='comic']`;
const FORM = `${WIZARD} .hoard-add-wizard__form .hoard-form`;
const STATUS = `${WIZARD} .hoard-add-wizard__status`;
const PICK = "[data-hoard-smoke='comic-hit']";
const NAME = "Berserk";
const ID = `Comics/${NAME}`;
const MAL_ID = "2";
/** Berserk's author on MyAnimeList. */
const AUTHOR = /Miura/;
/** The source's name on a Tenrai hit. */
const MAL = "MyAnimeList";
const IN_LIBRARY_LINK = "https://myanimelist.net/manga/121496";
const COMIC_VINE_LINK = "https://comicvine.gamespot.com/volume/4050-18166/";
const NO_KEY = ["Comic Vine", "Comic-Vine"];
const TITLE = ["Title", "Titel"].map((l) => `${FORM} [aria-label='${l}']`).join(", ");
/** What only the device cache holds: adding never writes it into the note. The author is one of them unless the user changed it in step 2. */
const CACHE_ONLY = ["Publisher", "Source kind", "Kind", "Author"];

/** Replaces the query and runs it at once (Enter skips the debounce). */
async function search(text) {
    await browser.execute((sel) => {
        window.document.querySelector(sel).value = "";
    }, QUERY);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

/** Marks the card of the comic section titled `NAME` that comes from MyAnimeList. */
const markHit = () =>
    browser.execute(
        (sel, name, source) => {
            const doc = window.document;
            const card = [...doc.querySelectorAll(sel)].find(
                (c) => c.querySelector(".hoard-result-card__title")?.textContent.trim() === name && (c.querySelector(".hoard-result-card__meta")?.textContent ?? "").includes(source),
            );
            if (!card) return false;
            doc.querySelectorAll("[data-hoard-smoke='comic-hit']").forEach((el) => el.removeAttribute("data-hoard-smoke"));
            card.setAttribute("data-hoard-smoke", "comic-hit");
            return true;
        },
        `${SECTION} .hoard-result-card`,
        NAME,
        MAL,
    );

const titleOf = () => browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", TITLE);

describe(STEP, () => {
    let hasVineKey;

    it("searches Berserk: the comics' section comes first; picking the MyAnimeList hit opens step 2, adding opens the detail", async () => {
        expect(existsSync(fileOf(ID))).toBe(false);
        // asked first: the settings cannot close while a dialog of the step is open
        hasVineKey = await hasKey("Comic Vine");
        await openComics();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        await shot(STEP, "open");
        await search(NAME);
        const order = await browser.execute(
            (sel) => [...window.document.querySelectorAll(sel)].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.section),
            `${WIZARD} .hoard-result-sections__section`,
        );
        expect(order[0]).toBe("comic");
        await until(`a MyAnimeList hit "${NAME}"`, markHit, 40000);
        await sleep(500); // covers
        await shot(STEP, "results");
        await click(PICK);
        await waitForSelector(FORM, 30000);
        await until("step 2 title", async () => (await titleOf()) === NAME, 5000);
        await shot(STEP, "prefilled");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("note created", () => existsSync(fileOf(ID)), 15000);
        await waitForSelector(DETAIL, 15000);
        await until("add dialog closed", () => gone(WIZARD));
        await sleep(1500); // the detail view asks the sources; none of that may reach the note beyond what step 2 saved
        await shot(STEP, "detail");
    });

    it("the note has the MAL id and category and none of the cache-only data; the detail shows the author", async () => {
        const { props, body } = readNote(ID);
        expect([props.get("Name"), props.get("Status")]).toEqual([NAME, "Plan to read"]);
        expect(props.get("MAL ID")).toBe(MAL_ID);
        expect(listOf(props.get("Category"))).toContain("Manga");
        expect(CACHE_ONLY.filter((k) => props.has(k))).toEqual([]);
        expect(body.trimStart().startsWith("## Notes")).toBe(true);
        // the detail view shows the source's author, which the note does not hold
        const text = await browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", DETAIL);
        expect(text).toMatch(AUTHOR);
    });

    it("a pasted MyAnimeList link skips the search and says the comic is in the library already", async () => {
        await closeModals();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        await search(IN_LIBRARY_LINK);
        await waitForSelector(FORM, 30000);
        await until("a title in step 2", async () => (await titleOf()) !== "", 5000);
        expect(await count(`${WIZARD} .hoard-result-card`)).toBe(0);
        expect(await count(`${WIZARD} .hoard-add-hint`)).toBe(1);
        await shot(STEP, "link");
        await click(`${WIZARD} .hoard-add-wizard__back`);
        await waitForSelector(QUERY);
    });

    it("a pasted Comic Vine link names the missing key", async () => {
        if (hasVineKey) {
            skipped(STEP, "the Comic Vine link without a key is only checked on a device without one");
            return;
        }
        await search(COMIC_VINE_LINK);
        await until(
            "status names the missing Comic Vine key",
            async () => {
                const text = await browser.execute((sel) => window.document.querySelector(sel)?.textContent ?? "", STATUS);
                return NO_KEY.some((w) => text.includes(w));
            },
            15000,
        );
        expect(await count(FORM)).toBe(0);
        await shot(STEP, "no-key");
    });
});
