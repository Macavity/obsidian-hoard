// Port of test/e2e/steps/statusEpisode.mjs: the detail view of a series ticks the next episode (Season 2, episode 4) and
// changes the status through the pill. The note on disk then differs in exactly `Seasons`, `Progress`, `Status`,
// `Date Modified` and `Last Watched`; the body stays. No restore at the end: every variant has its own copy of the vault.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, parseNote } from "../../entries.mjs";
import { click, shot, until, vaultPath, waitForSelector } from "../support.mjs";

const ID = "Series/Severance";
const COMMAND = "hoard:open-panel";
const SCROLLER = ".hoard-watchlist__shelves";
const CARD = `.hoard-card-grid > [data-id='${ID}']`;
const DETAIL = ".modal .hoard-detail";
const NEXT_EPISODE = `${DETAIL} .hoard-episodes__cell:not(.is-watched)`;
const STATUS = `${DETAIL} .hoard-detail__status`;
/** The status label in English and German. */
const DROPPED = ["Dropped", "Abgebrochen"];
const EXPECTED_CHANGES = ["Date Modified", "Last Watched", "Progress", "Seasons", "Status"];

const readNote = () => parseNote(readFileSync(join(vaultPath(), "Hoard", `${ID}.md`), "utf8"));

/** The `Watched` range text of each season in the nested `Seasons` list, quotes stripped. */
const watchedPerSeason = (seasons) =>
    (seasons ?? "")
        .split(/\n\s*- /)
        .slice(1)
        .map((block) => /Watched:\s*"?([^"\n]*)"?/.exec(block)?.[1]?.trim() ?? "");

/** Scrolls the shelves until a grid holds the card (a grid holds only the visible rows). */
const scrollToCard = () =>
    until(`card ${ID}`, async () =>
        browser.execute(
            (body, card) => {
                if (body.querySelector(card)) return true;
                body.scrollTop = body.scrollTop + body.clientHeight / 2 >= body.scrollHeight - body.clientHeight ? 0 : body.scrollTop + body.clientHeight / 2;
                return false;
            },
            await browser.$(SCROLLER),
            CARD,
        ),
    );

describe("statusEpisode", () => {
    it("ticks the next episode and drops the series; the note on disk changes in exactly five properties", async () => {
        const before = readNote();
        expect(before.props.get("Status")).toBe("Watching");
        expect(watchedPerSeason(before.props.get("Seasons"))).toEqual(["1-9", "1-3"]);

        await until("open command", () => browser.executeObsidian(({ app }, id) => !!app.commands.commands[id], COMMAND), 30000);
        await browser.executeObsidianCommand(COMMAND);
        await waitForSelector(SCROLLER);
        await scrollToCard();
        await click(CARD);
        await waitForSelector(`${DETAIL} .hoard-episodes__cell`);
        await shot("statusEpisode", "open");

        await click(NEXT_EPISODE);
        const cells = await browser.$$(`${DETAIL} .hoard-episodes__season:nth-child(2) .hoard-episodes__cell`);
        expect(await cells[3].getText()).toBe("✓");
        await shot("statusEpisode", "episode");
        await until("Season 2 watched 1-4 on disk", () => watchedPerSeason(readNote().props.get("Seasons"))[1] === "1-4");

        await click(STATUS);
        const pick = await browser.$$(".menu .menu-item").find(async (el) => DROPPED.includes((await el.getText()).trim()));
        await pick.click();
        await until("Status: Dropped on disk", () => readNote().props.get("Status") === "Dropped");
        await until("menu gone", async () => (await browser.$$(".menu, .suggestion-bg").length) === 0);
        await shot("statusEpisode", "status");

        const after = readNote();
        expect(changedKeys(before.props, after.props)).toEqual(EXPECTED_CHANGES);
        expect(watchedPerSeason(after.props.get("Seasons"))).toEqual(["1-9", "1-4"]);
        expect(after.props.get("Progress")).toBe("68");
        expect(after.body).toBe(before.body);
    });
});
