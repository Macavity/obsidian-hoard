// Step "addLink": a link pasted into the add dialog skips the search. An IMDb link and a MAL link open step 2 directly,
// prefilled with the title and the type (both titles are in the test vault, so a hint says so); "Back" returns to the search. Without a TMDB key, a TMDB link tells the user so
// and opens nothing. Nothing is added.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { closePanel, count, hasKey, openPanel, skipped, until } from "../entries.mjs";
import { click, closeModals, press, type, waitForSelector } from "../ui.mjs";

const WIZARD = ".modal .hoard-add-wizard";
const QUERY = `${WIZARD} .hoard-add-wizard__query`;
const FORM = `${WIZARD} .hoard-add-wizard__form .hoard-form`;
const STATUS = `${WIZARD} .hoard-add-wizard__status`;
const NO_TMDB_KEY = ["TMDB"];

async function paste(text) {
    evalJs(`(() => { const el = document.querySelector(${JSON.stringify(QUERY)}); el.value = ''; return 'ok'; })()`);
    await click(QUERY);
    await type(text);
    await press("Enter");
}

const field = (labels) => evalJs(`document.querySelector(${JSON.stringify(labels.map((l) => `${FORM} [aria-label='${l}']`).join(", "))})?.value ?? ''`);

/** Pastes `link` and expects step 2 with `title` and `type`, no search sections in between. */
async function linkOpensForm(ctx, link, title, type, shot) {
    await paste(link);
    await waitForSelector(FORM, 30000);
    await until(`title ${title}`, () => field(["Title", "Titel"]) === title, 5000);
    assert(field(["Type", "Typ"]) === type, `type: ${field(["Type", "Typ"])}`);
    assert(count(`${WIZARD} .hoard-result-card`) === 0, "a link is not searched as text");
    assert(count(`${WIZARD} .hoard-add-hint`) === 1, "step 2 says the title is already in the library");
    ctx.shot(shot);
    await click(`${WIZARD} .hoard-add-wizard__back`);
    await waitForSelector(QUERY);
}

async function run(ctx) {
    const tmdbKey = await hasKey("TMDB");
    try {
        await openPanel();
        await click(".hoard-watchlist__add");
        await waitForSelector(QUERY);
        await linkOpensForm(ctx, "https://www.imdb.com/title/tt0133093/", "The Matrix", "Movie", "imdb");
        await linkOpensForm(ctx, "https://myanimelist.net/anime/1/Cowboy_Bebop", "Cowboy Bebop", "Anime", "mal");
        if (tmdbKey) {
            skipped(ctx, "addLink", "the TMDB link without a key is only checked on a device without one");
        } else {
            await paste("https://www.themoviedb.org/movie/603-the-matrix");
            await until("status names the missing TMDB key", () => NO_TMDB_KEY.some((w) => evalJs(`document.querySelector(${JSON.stringify(STATUS)})?.textContent ?? ''`).includes(w)), 15000);
            assert(count(FORM) === 0, "no form without the key");
            ctx.shot("tmdb-no-key");
        }
    } finally {
        await closeModals();
        closePanel();
    }
}

export const addLinkStep = { name: "addLink", run };
