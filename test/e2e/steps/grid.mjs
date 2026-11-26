// Step "grid": the ribbon entry (desktop) or the command "Open panel" (phone) opens the Hoard view, which shows one card
// per note of the test vault in the grids of its type, newest first; the note with invalid YAML has none. Opening it again keeps a single view.
import { assert, evalJs, waitFor } from "../../../scripts/lib/cli.mjs";
import { gridIds } from "../library.mjs";
import { click, waitForSelector } from "../ui.mjs";

const VIEW = "hoard-view";
const COMMAND = "hoard:open-panel";
const RIBBON = ".side-dock-ribbon-action[aria-label='Hoard']";
/** The grids of the default "By type" shelf, each in grid order: Date Added descending, undated last. */
const EXPECTED = {
    Movie: [
        "Movie/Unreadable Value",
        "Movie/Unseen",
        "Movie/Favourite Film",
        "Movie/Fresh Release",
        "Movie/Broken Favourite",
        "Movie/Heat",
        "Movie/The Matrix",
        "Movie/Alien",
        "Movie/Home Video",
        "Movie/Broken Sources",
    ],
    Series: ["Series/Two Seasons", "Series/Almost Done", "Series/Severance", "Series/Favourite Show", "Series/Breaking Bad", "Series/Minimal Entry"],
    Anime: ["Anime/Frieren", "Anime/Rewatch Club", "Anime/Cowboy Bebop"],
};
/** Bucket header label → type, English and German. */
const TYPE_OF = { Movie: "Movie", Film: "Movie", Series: "Series", Serie: "Series", Anime: "Anime" };
const INVALID_YAML = "Movie/Broken Properties";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const leafCount = () => Number(evalJs(`String(app.workspace.getLeavesOfType('${VIEW}').length)`));
const runCommand = () => evalJs(`String(app.commands.executeCommandById('${COMMAND}'))`);
const closeViews = () => evalJs(`(app.workspace.detachLeavesOfType('${VIEW}'), 'ok')`);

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

        const grids = await gridIds();
        if (Object.values(grids).flat().includes(INVALID_YAML)) ctx.fail("the note with invalid YAML has a card");
        const byType = Object.fromEntries(Object.entries(grids).map(([header, ids]) => [TYPE_OF[header.replace(/\s*\(\d+\)$/, "")] ?? header, ids]));
        if (JSON.stringify(byType) !== JSON.stringify(EXPECTED)) ctx.fail(`grids expected ${JSON.stringify(EXPECTED)}, got ${JSON.stringify(byType)}`);
        await sleep(300);
        ctx.shot("grid");
    } finally {
        closeViews();
    }
}

export const gridStep = { name: "grid", run };
