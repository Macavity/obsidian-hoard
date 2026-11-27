// Port of test/e2e/steps/grid.mjs: the ribbon entry (desktop) or the command "Open panel" (phone) opens the Hoard view,
// which shows one card per note of the test vault in the grids of its type, newest first; the note with invalid YAML
// has none. Opening it again keeps a single view.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { closePanel } from "../entries.mjs";
import { gridIds } from "../library.mjs";
import { shot, sleep, until, variant } from "../support.mjs";
import { click, waitForSelector } from "../ui.mjs";

const STEP = "grid";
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

const leafCount = () => browser.executeObsidian(({ app }, view) => app.workspace.getLeavesOfType(view).length, VIEW);
const runCommand = () => browser.executeObsidianCommand(COMMAND);

describe(STEP, () => {
    it("opens one Hoard view through the ribbon (desktop) or the command (phone)", async () => {
        await until("open command", () => browser.executeObsidian(({ app }, id) => !!app.commands.commands[id], COMMAND), 30000);
        await closePanel();
        // the phone keeps the ribbon in a drawer; the command is its way in
        if (variant() === "phone") await runCommand();
        else await click(RIBBON);
        await waitForSelector(".hoard-watchlist .hoard-card");
        expect(await leafCount()).toBe(1);
    });

    it("opening it again keeps a single view", async () => {
        await runCommand();
        await sleep(300);
        expect(await leafCount()).toBe(1);
    });

    it("shows a card per note in the grids of its type, newest first", async () => {
        const grids = await gridIds();
        expect(Object.values(grids).flat()).not.toContain(INVALID_YAML);
        const byType = Object.fromEntries(Object.entries(grids).map(([header, ids]) => [TYPE_OF[header.replace(/\s*\(\d+\)$/, "")] ?? header, ids]));
        expect(byType).toEqual(EXPECTED);
        await sleep(300);
        await shot(STEP, "grid");
    });
});
