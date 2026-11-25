// Step "grid": the ribbon entry (desktop) or the command "Open panel" (phone) opens the Hoard view, which shows one card
// per note of the test vault, newest first; the note with invalid YAML has none. Opening it again keeps a single view.
import { assert, evalJs, waitFor } from "../../../scripts/lib/cli.mjs";
import { click, waitForSelector } from "../ui.mjs";

const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
const RIBBON = ".side-dock-ribbon-action[aria-label='Hoard']";
const BODY = ".hoard-watchlist__body";
/** The notes of hoard-test-vault/Hoard in grid order: Date Added descending, ties and undated by title. */
const EXPECTED = [
    "Series/Two Seasons",
    "Movie/Unreadable Value",
    "Series/Almost Done",
    "Movie/Unseen",
    "Series/Severance",
    "Anime/Frieren",
    "Movie/Heat",
    "Movie/The Matrix",
    "Series/Breaking Bad",
    "Anime/Cowboy Bebop",
    "Movie/Alien",
    "Movie/Home Video",
    "Movie/Broken Sources",
    "Series/Minimal Entry",
];
const INVALID_YAML = "Movie/Broken Properties";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leafCount = () => Number(evalJs(`String(app.workspace.getLeavesOfType('${VIEW}').length)`));
const runCommand = () => evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
const closeViews = () => evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);

/**
 * Scrolls the grid to `top` and returns the ids of the cards it holds then, plus whether it reached the end. Chromium
 * fires the scroll event on the next frame, which a covered window never runs: it is fired here, as that frame would.
 */
function cardsAt(top) {
    return JSON.parse(evalJs(`(() => {
    const body = document.querySelector(${JSON.stringify(BODY)});
    body.scrollTop = ${top};
    body.dispatchEvent(new Event('scroll'));
    const ids = [...body.querySelectorAll('.hoard-card-grid > [data-id]')].map((el) => el.dataset.id);
    return JSON.stringify({ ids, step: Math.max(1, Math.floor(body.clientHeight / 2)), end: body.scrollTop + body.clientHeight >= body.scrollHeight - 1 });
})()`));
}

/** Every card id in grid order: the grid holds only the visible rows, so it is read while scrolling down. */
async function allCardIds() {
    const seen = [];
    for (let top = 0, i = 0; i < 50; i++) {
        const { ids, step, end } = cardsAt(top);
        for (const id of ids) if (!seen.includes(id)) seen.push(id);
        if (end) break;
        top += step;
        await sleep(300); // the grid redraws on the scroll event
    }
    cardsAt(0);
    return seen;
}

async function open(variant) {
    await waitFor(() => evalJs(`String(!!app.commands.commands['${COMMAND}'])`) === "true", 30000, 250);
    closeViews();
    // the phone keeps the ribbon in a drawer; the command is its way in
    if (variant === "phone") runCommand();
    else await click(RIBBON);
    await waitForSelector(".hoard-watchlist .hoard-card");
}

async function run(ctx) {
    try {
        await open(ctx.variant);
        assert(leafCount() === 1, "one Hoard view after opening");
        runCommand();
        await sleep(300);
        if (leafCount() !== 1) ctx.fail(`opening again left ${leafCount()} Hoard views`);

        const ids = await allCardIds();
        if (ids.includes(INVALID_YAML)) ctx.fail("the note with invalid YAML has a card");
        if (JSON.stringify(ids) !== JSON.stringify(EXPECTED)) ctx.fail(`cards expected ${EXPECTED.join(", ")}, got ${ids.join(", ")}`);
        await sleep(300);
        ctx.shot("grid");
    } finally {
        closeViews();
    }
}

export const gridStep = { name: "grid", run };
