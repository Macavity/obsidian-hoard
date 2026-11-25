// Step "sourcesDetail": the detail view shows what the sources know next to what the note says. A film with an IMDb id
// gets the IMDb badge, directors and cast from Cinemeta, the trailer button and its category chips; an anime with a MAL
// id gets the MAL badge from Tenrai. The note's Director and Trailer win over the sources, hand-added cast carries its
// remove button. A title without a source id says it has no community rating; broken values in the new properties cost
// only their own field. Opening the details writes nothing into these notes. The series with an id and no seasons got
// them when the plugin started. With an OMDb key the film also shows the Rotten Tomatoes badge.
import { assert } from "../../../scripts/lib/cli.mjs";
import { DETAIL, closePanel, count, hasKey, openDetail, readNote, skipped, sleep, texts, until } from "../entries.mjs";
import { closeModals } from "../ui.mjs";

const IDS = ["Movie/The Matrix", "Movie/Alien", "Movie/Home Video", "Anime/Cowboy Bebop", "Movie/Broken Sources"];
const SOURCE_WAIT = 40000;
/** The names text of the director row and of the cast row (the phone puts a studio row first; it has no "+"). */
const creditRows = () => texts(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__names`);
const directorRow = () => creditRows()[0] ?? "";
const castRow = () => creditRows()[1] ?? "";

async function matrix(ctx, omdbKey) {
    await openDetail("Movie/The Matrix");
    await until("IMDb badge", () => count(`${DETAIL} .hoard-rating-badge--imdb`) === 1, SOURCE_WAIT);
    await until("directors from the sources", () => directorRow().includes("Wachowski"), SOURCE_WAIT);
    await until("cast from the sources", () => castRow().includes("Keanu Reeves"), SOURCE_WAIT);
    assert(count(`${DETAIL} .hoard-trailer-btn`) === 1, "trailer button");
    const chips = texts(`${DETAIL} .hoard-detail__category`);
    assert(JSON.stringify(chips) === JSON.stringify(["Sci-Fi", "Favourites"]), `category chips: ${chips.join(", ")}`);
    if (omdbKey) await until("Rotten Tomatoes badge", () => count(`${DETAIL} .hoard-rating-badge--rotten-tomatoes`) === 1, SOURCE_WAIT);
    else skipped(ctx, "sourcesDetail", "Rotten Tomatoes badge");
    await sleep(500);
    ctx.shot("film");
    await closeModals();
}

async function overrides(ctx) {
    await openDetail("Movie/Alien");
    // the cast comes from the sources; once it is there, the fetched directors would be too
    await until("cast from the sources", () => castRow().includes("Sigourney Weaver"), SOURCE_WAIT);
    const shown = directorRow();
    assert(shown === "Hand Written Director", `the note's Director wins: ${shown}`);
    assert(count(`${DETAIL} .hoard-trailer-btn--play`) === 1, "the note's Trailer makes the trailer button play");
    const manual = texts(`${DETAIL} .hoard-credits__name--manual .hoard-credits__name-text`);
    assert(JSON.stringify(manual) === JSON.stringify(["Hand Added Actor"]), `hand-added cast: ${manual.join(", ")}`);
    assert(count(`${DETAIL} .hoard-credits__name--manual .hoard-credits__remove`) === 1, "hand-added cast can be removed");
    ctx.shot("overrides");
    await closeModals();
}

async function noSource(ctx) {
    await openDetail("Movie/Home Video");
    await sleep(1000);
    assert(count(`${DETAIL} .hoard-community__empty`) === 1, "no community rating");
    assert(count(`${DETAIL} .hoard-trailer-btn--fetch`) === 1, "muted trailer button");
    assert(count(`${DETAIL} .hoard-credits__row:has(.hoard-credits__add) .hoard-credits__none`) === 2, "director and cast show —");
    ctx.shot("no-source");
    await closeModals();
}

async function anime(ctx) {
    await openDetail("Anime/Cowboy Bebop");
    await until("MAL badge", () => count(`${DETAIL} .hoard-rating-badge--myanimelist`) === 1, SOURCE_WAIT);
    ctx.shot("anime");
    await closeModals();
}

async function broken(ctx) {
    await openDetail("Movie/Broken Sources");
    await sleep(1500);
    // a community rating that is no number counts as none; a trailer that is no https link is never opened
    assert(count(`${DETAIL} .hoard-trailer-btn--play`) === 0, "javascript: trailer is not offered");
    assert(count(`${DETAIL} .hoard-detail__category`) === 0, "unreadable Category shows no chip");
    ctx.shot("broken");
    await closeModals();
}

/** The series with an IMDb id and no seasons: the start of the plugin asked the sources for them. */
async function seasonsFilled() {
    await until("Breaking Bad got its seasons", () => (readNote("Series/Breaking Bad").props.get("Seasons") ?? "").includes("Season 5"), 60000);
}

/** A source id the sources report is written into the note (in the background, without a stamp); nothing else is. */
const withoutTmdbId = (text) => text.replace(/^TMDB ID: \d+\n/m, "");

async function run(ctx) {
    const omdbKey = await hasKey("OMDb");
    const before = new Map(IDS.map((id) => [id, readNote(id).text]));
    try {
        await matrix(ctx, omdbKey);
        await overrides(ctx);
        await noSource(ctx);
        await anime(ctx);
        await broken(ctx);
        await seasonsFilled();
        const changed = IDS.filter((id) => withoutTmdbId(readNote(id).text) !== withoutTmdbId(before.get(id))).map((id) => {
            const lines = readNote(id).text.split("\n").filter((l) => !before.get(id).split("\n").includes(l));
            return `${id} (${lines.join(" / ")})`;
        });
        assert(changed.length === 0, `opening the detail view changed ${changed.join(", ")}`);
    } finally {
        await closeModals();
        closePanel();
    }
}

export const sourcesDetailStep = { name: "sourcesDetail", run };
