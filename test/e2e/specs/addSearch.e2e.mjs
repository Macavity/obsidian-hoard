// Step "addSearch": "+" opens the add dialog. A search answers in the sections Anime, Series and
// Movies (without a key through Cinemeta and Tenrai), Comics and Books last when their sources find the title too, and the anime the library holds is marked. A series hit opens
// step 2 prefilled; adding it opens its detail view, and the note on disk has exactly the properties a search adds:
// ids, cover and seasons, none of the data that stays in the device cache.
import { existsSync } from "node:fs";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, count, fileOf, gone, listOf, mark, openPanel, readNote, texts } from "../entries.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, press, type, waitForSelector } from "../ui.mjs";

const STEP = "addSearch";
const WIZARD = ".modal .hoard-add-wizard";
const QUERY = `${WIZARD} .hoard-add-wizard__query`;
const SECTION = (kind) => `${WIZARD} .hoard-result-sections__section[data-section='${kind}']`;
const FORM = `${WIZARD} .hoard-add-wizard__form .hoard-form`;
const PICK = "[data-hoard-smoke='hit']";
const ID = "Series/Firefly";
const IMDB_ID = "tt0303461";
/** A new series note from a search hit, in note order. */
const EXPECTED_KEYS = [
    "Name",
    "Type",
    "Status",
    "Priority",
    "Rating",
    "Runtime",
    "Date Started",
    "Date Finished",
    "Date Added",
    "Date Modified",
    "Release Date",
    "Cover",
    "URL",
    "IMDb ID",
    "TMDB ID",
    "Seasons",
];
/** What only the device cache holds: adding never writes it into the note. */
const CACHE_ONLY = ["Director", "Cast", "Studio", "Community Rating", "Trailer"];

/** Replaces the search text and runs the search at once (Enter skips the debounce). */
async function search(text) {
    await browser.execute((sel) => {
        window.document.querySelector(sel).value = "";
    }, QUERY);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

const cardsIn = (kind) => count(`${SECTION(kind)} .hoard-result-card`);

/** The order of the visible sections. */
const sectionOrder = () =>
    browser.execute(
        (sel) => [...window.document.querySelectorAll(sel)].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.section),
        `${WIZARD} .hoard-result-sections__section`,
    );

/** Title, meta and "In library" badge of every hit stay inside their card; a long title wraps and the badge is never cut. */
const textOutsideCards = () =>
    browser.execute(
        (sel) =>
            [...window.document.querySelectorAll(sel)].flatMap((card) => {
                const box = card.getBoundingClientRect();
                return [...card.querySelectorAll(".hoard-result-card__title, .hoard-result-card__meta, .hoard-result-card__badge")]
                    .filter((el) => {
                        const r = el.getBoundingClientRect();
                        return r.left < box.left - 1 || r.right > box.right + 1 || (!el.classList.contains("hoard-result-card__meta") && el.scrollWidth > el.clientWidth + 1);
                    })
                    .map((el) => el.textContent);
            }),
        `${WIZARD} .hoard-result-card`,
    );

const fieldValue = (labels) =>
    browser.execute((sel) => window.document.querySelector(sel)?.value ?? "", labels.map((l) => `${FORM} [aria-label='${l}']`).join(", "));

describe(STEP, () => {
    it("searches Cowboy Bebop: hits in Anime, Series and Movies in that order, the library's anime marked", async () => {
        expect(existsSync(fileOf(ID))).toBe(false);
        await openPanel();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        await shot(STEP, "open");
        await search("Cowboy Bebop");
        await until(
            "hits in Anime, Series and Movies",
            async () => {
                for (const k of ["anime", "series", "movie"]) if ((await cardsIn(k)) === 0) return false;
                return true;
            },
            40000,
        );
        // the comic and book sources may know the title as well (a manga or a novel of the same name): their sections come last
        const order = await sectionOrder();
        expect(order.filter((k) => k !== "comic" && k !== "book")).toEqual(["anime", "series", "movie"]);
        expect(order.slice(0, 3)).toEqual(["anime", "series", "movie"]);
        const marked = await texts(`${SECTION("anime")} .hoard-result-card.is-marked .hoard-result-card__title`);
        expect(marked).toContain("Cowboy Bebop");
        expect(await textOutsideCards()).toEqual([]);
        await sleep(500); // posters
        await shot(STEP, "results");
    });

    it("a series hit opens step 2 prefilled; adding it opens the detail view", async () => {
        await search("Firefly");
        await until("series hit Firefly", () => mark(`${SECTION("series")} .hoard-result-card__title`, ["Firefly"], "hit"), 40000);
        await click(PICK);
        await waitForSelector(FORM, 30000);
        expect(await fieldValue(["Title", "Titel"])).toBe("Firefly");
        expect(await fieldValue(["Type", "Typ"])).toBe("Series");
        await shot(STEP, "prefilled");
        await click(`${FORM} .modal-button-container .mod-cta`);
        await until("note created", () => existsSync(fileOf(ID)), 15000);
        await waitForSelector(DETAIL, 15000);
        await until("add dialog closed", () => gone(WIZARD));
        await sleep(1500); // the detail view asks the sources; none of that may reach the note
        await shot(STEP, "detail");
    });

    it("the new note has exactly the properties a search adds", () => {
        const { props } = readNote(ID);
        expect([...props.keys()]).toEqual(EXPECTED_KEYS);
        expect(CACHE_ONLY.filter((k) => props.has(k))).toEqual([]);
        expect(props.get("IMDb ID")).toBe(IMDB_ID);
        expect([props.get("Name"), props.get("Type"), props.get("Status")]).toEqual(["Firefly", "Series", "Plan to watch"]);
        expect(props.get("Cover")).toMatch(/^https:\/\//);
        expect(props.get("Seasons").split("\n  - ").length - 1).toBeGreaterThanOrEqual(1);
        const episodes = [...props.get("Seasons").matchAll(/Episodes: (\d+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
        expect(episodes).toBeGreaterThanOrEqual(14);
        expect(props.has("Progress")).toBe(false);
        expect(props.has("Total Episodes")).toBe(false);
        expect(listOf(props.get("Category"))).toEqual([]);
    });
});
