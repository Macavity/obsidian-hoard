// Step "comicsAddSearch": "+" on the Comics tab opens the add dialog with the comics' section on top. Like addSearch it asks
// the live sources (Tenrai and Wikidata need no key): a search for "Berserk" answers with a MyAnimeList hit; picking it
// opens step 2 prefilled, and adding it opens the detail view. The note in Comics/ has the MAL id, the category the
// source kind maps to and the text below the properties, and none of the data that stays in the device cache (publisher,
// source kind, author), which the detail view shows all the same. Like addLink, a pasted MyAnimeList manga link skips the search and opens step 2 with a hint that the
// comic is in the library already (nothing is added); a pasted Comic Vine link says the key is missing where the device
// holds none and is skipped where it does. The added note is removed at the end, so the phone variant starts clean.
import { existsSync } from "node:fs";
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, closePanel, count, fileOf, gone, hasKey, listOf, readNote, sleep, skipped, until } from "../entries.mjs";
import { openComics, resetListState, restore, snapshot } from "../library.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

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
    evalJs(`(() => { const el = document.querySelector(${JSON.stringify(QUERY)}); el.value = ''; return 'ok'; })()`);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

/** Marks the card of the comic section titled `NAME` that comes from MyAnimeList. */
const markHit = () =>
    evalJs(`(() => {
    const card = [...document.querySelectorAll(${JSON.stringify(`${SECTION} .hoard-result-card`)})].find((c) =>
        c.querySelector('.hoard-result-card__title')?.textContent.trim() === ${JSON.stringify(NAME)} && (c.querySelector('.hoard-result-card__meta')?.textContent ?? '').includes(${JSON.stringify(MAL)}));
    if (!card) return 'false';
    document.querySelectorAll("[data-hoard-smoke='comic-hit']").forEach((el) => el.removeAttribute('data-hoard-smoke'));
    card.setAttribute('data-hoard-smoke', 'comic-hit');
    return 'true';
})()`) === "true";

const titleOf = () => evalJs(`document.querySelector(${JSON.stringify(TITLE)})?.value ?? ''`);

async function pickAndAdd(ctx) {
    await search(NAME);
    const order = JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${WIZARD} .hoard-result-sections__section`)})].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.section))`));
    assert(order[0] === "comic", `the comics' section comes first from the Comics tab (${order.join(", ")})`);
    await until(`a MyAnimeList hit "${NAME}"`, markHit, 40000);
    await sleep(500); // covers
    ctx.shot("results");
    await click(PICK);
    await waitForSelector(FORM, 30000);
    await until("step 2 title", () => titleOf() === NAME, 5000);
    ctx.shot("prefilled");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("note created", () => existsSync(fileOf(ID)), 15000);
    await waitForSelector(DETAIL, 15000);
    await until("add dialog closed", () => gone(WIZARD));
    await sleep(1500); // the detail view asks the sources; none of that may reach the note beyond what step 2 saved
    ctx.shot("detail");
}

/** The detail view shows the source's author, which the note does not hold. */
function checkDetailAuthor() {
    const text = evalJs(`document.querySelector(${JSON.stringify(DETAIL)})?.textContent ?? ''`);
    assert(AUTHOR.test(text), `the detail shows the source's author (${text.slice(0, 200)})`);
}

function checkNote() {
    const { props, body } = readNote(ID);
    assert(props.get("Name") === NAME && props.get("Status") === "Plan to read", `name ${props.get("Name")}, status ${props.get("Status")}`);
    assert(props.get("MAL ID") === MAL_ID, `MAL ID: ${props.get("MAL ID")}`);
    assert(listOf(props.get("Category")).includes("Manga"), `Category: ${props.get("Category")}`);
    const cacheOnly = CACHE_ONLY.filter((k) => props.has(k));
    assert(cacheOnly.length === 0, `cache-only properties in the note: ${cacheOnly.join(", ")}`);
    assert(body.trimStart().startsWith("## Notes"), `body: ${JSON.stringify(body)}`);
}

/** Pastes a link: no search sections, step 2 with a title and the hint that the comic is in the library already. */
async function linkInLibrary(ctx) {
    await click(".hoard-list__add");
    await waitForSelector(QUERY);
    await search(IN_LIBRARY_LINK);
    await waitForSelector(FORM, 30000);
    await until("a title in step 2", () => titleOf() !== "", 5000);
    assert(count(`${WIZARD} .hoard-result-card`) === 0, "a link is not searched as text");
    assert(count(`${WIZARD} .hoard-add-hint`) === 1, "step 2 says the comic is in the library already");
    ctx.shot("link");
    await click(`${WIZARD} .hoard-add-wizard__back`);
    await waitForSelector(QUERY);
}

async function comicVineLink(ctx, hasVineKey) {
    if (hasVineKey) {
        skipped(ctx, "comicsAddSearch", "the Comic Vine link without a key is only checked on a device without one");
        return;
    }
    await search(COMIC_VINE_LINK);
    await until("status names the missing Comic Vine key", () => NO_KEY.some((w) => evalJs(`document.querySelector(${JSON.stringify(STATUS)})?.textContent ?? ''`).includes(w)), 15000);
    assert(count(FORM) === 0, "no form without the key");
    ctx.shot("no-key");
}

async function run(ctx) {
    const before = snapshot();
    assert(!existsSync(fileOf(ID)), `${ID} does not exist yet`);
    // asked first: the settings cannot close while a dialog of the step is open
    const hasVineKey = await hasKey("Comic Vine");
    try {
        await openComics();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        ctx.shot("open");
        await pickAndAdd(ctx);
        checkNote();
        checkDetailAuthor();
        await closeModals();
        await linkInLibrary(ctx);
        await comicVineLink(ctx, hasVineKey);
    } finally {
        await closeModals();
        closePanel();
        await restore(before);
        await resetListState();
    }
}

export const comicsAddSearchStep = { name: "comicsAddSearch", run };
