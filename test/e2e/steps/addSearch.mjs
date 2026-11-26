// Step "addSearch": "+" opens the add dialog. A search answers in the sections Anime, Series and Movies (without a key
// through Cinemeta and Tenrai), Comics last when the comic sources find the title too, and the anime the library holds
// is marked. A series hit opens step 2 prefilled; adding
// it opens its detail view, and the note on disk has exactly the properties a search adds: ids, cover and seasons, none
// of the data that stays in the device cache. The note is removed at the end, so the phone variant starts clean.
import { existsSync } from "node:fs";
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, closePanel, count, fileOf, gone, listOf, mark, openPanel, readNote, removeNote, sleep, texts, until } from "../entries.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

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
    "Progress",
    "Total Episodes",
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
    evalJs(`(() => { const el = document.querySelector(${JSON.stringify(QUERY)}); el.value = ''; return 'ok'; })()`);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

const cardsIn = (kind) => count(`${SECTION(kind)} .hoard-result-card`);

/** The order of the visible sections. */
const sectionOrder = () =>
    JSON.parse(evalJs(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${WIZARD} .hoard-result-sections__section`)})].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.section))`));

async function searchSections(ctx) {
    await search("Cowboy Bebop");
    await until("hits in Anime, Series and Movies", () => ["anime", "series", "movie"].every((k) => cardsIn(k) > 0), 40000);
    // the comic sources may know the title as well (a manga of the same name): their section comes last
    const order = sectionOrder().filter((k, i, all) => k !== "comic" || i !== all.length - 1);
    assert(JSON.stringify(order) === JSON.stringify(["anime", "series", "movie"]), `section order: ${sectionOrder().join(", ")}`);
    const marked = texts(`${SECTION("anime")} .hoard-result-card.is-marked .hoard-result-card__title`);
    assert(marked.includes("Cowboy Bebop"), `the anime in the library is marked (marked: ${marked.join(", ")})`);
    checkCardText();
    await sleep(500); // posters
    ctx.shot("results");
}

/** Title, meta and "In library" badge of every hit stay inside their card; a long title wraps and the badge is never cut. */
function checkCardText() {
    const outside = JSON.parse(
        evalJs(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${WIZARD} .hoard-result-card`)})].flatMap((card) => {
    const box = card.getBoundingClientRect();
    return [...card.querySelectorAll('.hoard-result-card__title, .hoard-result-card__meta, .hoard-result-card__badge')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1 || (!el.classList.contains('hoard-result-card__meta') && el.scrollWidth > el.clientWidth + 1); })
        .map((el) => el.textContent);
}))`),
    );
    assert(outside.length === 0, `hit text outside its card: ${outside.join(" | ")}`);
}

async function pickAndAdd(ctx) {
    await search("Firefly");
    await until("series hit Firefly", () => mark(`${SECTION("series")} .hoard-result-card__title`, ["Firefly"], "hit"), 40000);
    await click(PICK);
    await waitForSelector(FORM, 30000);
    const title = evalJs(`document.querySelector(${JSON.stringify(`${FORM} [aria-label='Title'], ${FORM} [aria-label='Titel']`)})?.value ?? ''`);
    assert(title === "Firefly", `step 2 title: ${title}`);
    const type = evalJs(`document.querySelector(${JSON.stringify(`${FORM} [aria-label='Type'], ${FORM} [aria-label='Typ']`)})?.value ?? ''`);
    assert(type === "Series", `step 2 type: ${type}`);
    ctx.shot("prefilled");
    await click(`${FORM} .modal-button-container .mod-cta`);
    await until("note created", () => existsSync(fileOf(ID)), 15000);
    await waitForSelector(DETAIL, 15000);
    await until("add dialog closed", () => gone(WIZARD));
    await sleep(1500); // the detail view asks the sources; none of that may reach the note
    ctx.shot("detail");
}

function checkNote() {
    const { props } = readNote(ID);
    const keys = [...props.keys()];
    assert(JSON.stringify(keys) === JSON.stringify(EXPECTED_KEYS), `properties: ${keys.join(", ")}`);
    const cacheOnly = CACHE_ONLY.filter((k) => props.has(k));
    assert(cacheOnly.length === 0, `cache-only properties in the note: ${cacheOnly.join(", ")}`);
    assert(props.get("IMDb ID") === IMDB_ID, `IMDb ID: ${props.get("IMDb ID")}`);
    assert(props.get("Name") === "Firefly" && props.get("Type") === "Series" && props.get("Status") === "Plan to watch", "name, type, status");
    assert(/^https:\/\//.test(props.get("Cover")), `Cover: ${props.get("Cover")}`);
    const seasons = props.get("Seasons").split("\n  - ").length - 1;
    assert(seasons >= 1, `Seasons: ${props.get("Seasons")}`);
    assert(Number(props.get("Total Episodes")) >= 14, `Total Episodes: ${props.get("Total Episodes")}`);
    assert(listOf(props.get("Category")).length === 0, "no category");
}

async function run(ctx) {
    assert(!existsSync(fileOf(ID)), `${ID} does not exist yet`);
    try {
        await openPanel();
        await click(".hoard-list__add");
        await waitForSelector(QUERY);
        ctx.shot("open");
        await searchSections(ctx);
        await pickAndAdd(ctx);
        checkNote();
    } finally {
        await closeModals();
        closePanel();
        await removeNote(ID);
    }
}

export const addSearchStep = { name: "addSearch", run };
