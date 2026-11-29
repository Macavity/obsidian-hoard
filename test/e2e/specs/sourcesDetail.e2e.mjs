// Step "sourcesDetail": the detail view shows what the sources know next to what the note says. A
// film with an IMDb id gets the IMDb badge, directors and cast from Cinemeta, the trailer button and its category chips;
// an anime with a MAL id gets the MAL badge from Tenrai. The note's Director and Trailer win over the sources,
// hand-added cast carries its remove button. A title without a source id says it has no community rating; broken values
// in the new properties cost only their own field. Opening the details writes nothing into these notes. The series with
// an id and no seasons gets them when its detail view opens. With an OMDb key the film also shows the Rotten Tomatoes badge.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { DETAIL, count, hasKey, openDetail, readNote, texts } from "../entries.mjs";
import { shot, skipped, sleep, until } from "../support.mjs";
import { closeModals } from "../ui.mjs";

const STEP = "sourcesDetail";
const IDS = ["Movie/The Matrix", "Movie/Alien", "Movie/Home Video", "Anime/Cowboy Bebop", "Movie/Broken Sources"];
const SOURCE_WAIT = 40000;
/** The names text of the director row and of the cast row (the phone puts a studio row first; it has no "+"). */
const creditRows = () => texts(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__names`);
const directorRow = async () => (await creditRows())[0] ?? "";
const castRow = async () => (await creditRows())[1] ?? "";
const countIs = (selector, n) => async () => (await count(selector)) === n;

/** Layout of the credits: the separator sits right behind its name, a hidden "x" takes no room (mouse), a studio row is never empty. */
const creditsLayout = () =>
    browser.execute((detail) => {
        const doc = window.document;
        const out = [];
        const hover = window.matchMedia("(hover: hover)").matches;
        for (const item of doc.querySelectorAll(`${detail} .hoard-credits__name`)) {
            const text = item.querySelector(".hoard-credits__name-text");
            const tail = [...item.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
            const name = text.textContent;
            if (tail) {
                const range = doc.createRange();
                range.selectNodeContents(tail);
                const gap = range.getBoundingClientRect().left - text.getBoundingClientRect().right;
                if (gap > 1.5) out.push(`${name}: gap ${gap.toFixed(1)}`);
            }
            const x = item.querySelector(".hoard-credits__remove");
            if (x && hover) {
                const extra = item.getBoundingClientRect().width - text.getBoundingClientRect().width - (tail ? 8 : 0);
                if (extra > 1.5) out.push(`${name}: hidden x takes ${extra.toFixed(1)}`);
            }
        }
        for (const row of doc.querySelectorAll(`${detail} .hoard-credits__row`)) {
            if (!row.querySelector(".hoard-credits__add") && row.querySelector(".hoard-credits__none")) out.push("empty studio row");
        }
        return out;
    }, DETAIL);

/** The footer buttons (Remove, heart, collection, Edit) share one row: the smaller heart is centred on it. */
const footerMids = () =>
    browser.execute(
        (sel) =>
            [...window.document.querySelectorAll(sel)].map((b) => {
                const r = b.getBoundingClientRect();
                return Math.round(r.top + r.height / 2);
            }),
        `${DETAIL} .hoard-detail__footer button`,
    );

/** A source id the sources report is written into the note (in the background, without a stamp); nothing else is. */
const withoutTmdbId = (text) => text.replace(/^TMDB ID: \d+\n/m, "");

const ANIME = "Anime/Cowboy Bebop";
const MAL_ID = /^ {4}MAL ID: \d+$/m;

/** An anime's seasons are asked on open too: its season gets the `MAL ID`, and the rewritten line loses its quotes. */
const withoutSeasonFill = (text) =>
    withoutTmdbId(text)
        .replace(/^ {4}MAL ID: \d+\n/gm, "")
        .replace(/^( {4}Watched: )"([^"]*)"$/gm, "$1$2");

const normalised = (id, text) => (id === ANIME ? withoutSeasonFill(text) : withoutTmdbId(text));

describe(STEP, () => {
    let omdbKey;
    let before;

    it("shows the film's badges, credits, trailer and categories from the sources", async () => {
        omdbKey = await hasKey("OMDb");
        before = new Map(IDS.map((id) => [id, readNote(id).text]));
        await openDetail("Movie/The Matrix");
        await until("IMDb badge", countIs(`${DETAIL} .hoard-rating-badge--imdb`, 1), SOURCE_WAIT);
        await until("directors from the sources", async () => (await directorRow()).includes("Wachowski"), SOURCE_WAIT);
        await until("cast from the sources", async () => (await castRow()).includes("Keanu Reeves"), SOURCE_WAIT);
        expect(await count(`${DETAIL} .hoard-trailer-btn`)).toBe(1);
        expect(await texts(`${DETAIL} .hoard-detail__category`)).toEqual(["Sci-Fi", "Favourites"]);
        if (omdbKey) await until("Rotten Tomatoes badge", countIs(`${DETAIL} .hoard-rating-badge--rotten-tomatoes`, 1), SOURCE_WAIT);
        else skipped(STEP, "Rotten Tomatoes badge");
        await sleep(500);
        expect(await creditsLayout()).toEqual([]);
        await shot(STEP, "film");
        await closeModals();
    });

    it("the note's Director and Trailer win over the sources; hand-added cast can be removed", async () => {
        await openDetail("Movie/Alien");
        // the cast comes from the sources; once it is there, the fetched directors would be too
        await until("cast from the sources", async () => (await castRow()).includes("Sigourney Weaver"), SOURCE_WAIT);
        expect(await directorRow()).toBe("Hand Written Director");
        expect(await count(`${DETAIL} .hoard-trailer-btn--play`)).toBe(1);
        expect(await texts(`${DETAIL} .hoard-credits__name--manual .hoard-credits__name-text`)).toEqual(["Hand Added Actor"]);
        expect(await count(`${DETAIL} .hoard-credits__name--manual .hoard-credits__remove`)).toBe(1);
        expect(await creditsLayout()).toEqual([]);
        await until("collection button", countIs(`${DETAIL} .hoard-collection-button`, 1), SOURCE_WAIT);
        const mids = await footerMids();
        expect(mids.length).toBeGreaterThanOrEqual(2);
        expect(Math.max(...mids) - Math.min(...mids)).toBeLessThanOrEqual(2);
        await shot(STEP, "overrides");
        await closeModals();
    });

    it("a title without a source id has no community rating and a muted trailer button", async () => {
        await openDetail("Movie/Home Video");
        await sleep(1000);
        expect(await count(`${DETAIL} .hoard-community__empty`)).toBe(1);
        expect(await count(`${DETAIL} .hoard-trailer-btn--fetch`)).toBe(1);
        expect(await count(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__none`)).toBe(2);
        await shot(STEP, "no-source");
        await closeModals();
    });

    it("an anime with a MAL id gets the MAL badge", async () => {
        await openDetail("Anime/Cowboy Bebop");
        await until("MAL badge", countIs(`${DETAIL} .hoard-rating-badge--myanimelist`, 1), SOURCE_WAIT);
        await shot(STEP, "anime");
        await closeModals();
    });

    it("broken values cost only their own field", async () => {
        await openDetail("Movie/Broken Sources");
        await sleep(1500);
        // a trailer that is no https link is never opened
        expect(await count(`${DETAIL} .hoard-trailer-btn--play`)).toBe(0);
        expect(await count(`${DETAIL} .hoard-detail__category`)).toBe(0);
        await shot(STEP, "broken");
        await closeModals();
    });

    it("opening the details changed none of the notes; the series got its seasons when opened", async () => {
        // the series with an IMDb id and no seasons: opening its detail view asks the sources for them
        await openDetail("Series/Breaking Bad");
        await until("Breaking Bad got its seasons", () => (readNote("Series/Breaking Bad").props.get("Seasons") ?? "").includes("Season 5"), 60000);
        await closeModals();
        expect(readNote(ANIME).text).toMatch(MAL_ID);
        const changed = IDS.filter((id) => normalised(id, readNote(id).text) !== normalised(id, before.get(id))).map((id) => {
            const lines = readNote(id).text.split("\n").filter((l) => !before.get(id).split("\n").includes(l));
            return `${id} (${lines.join(" / ")})`;
        });
        expect(changed).toEqual([]);
    });
});
