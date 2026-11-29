// Step "statusEpisode": the detail view of a series ticks the next episode (Season 2, episode 4) and
// changes the status through the pill. The note on disk then differs in exactly `Seasons`, `Status`,
// `History`, `Date Modified` and `Last Watched`; the body stays. The detail view shows the history rows. No restore at the end: every variant has its own copy of the vault.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, DETAIL, mark, openPanel, readNote, scrollToCard } from "../entries.mjs";
import { shot, until } from "../support.mjs";
import { click, count, waitForSelector } from "../ui.mjs";

const ID = "Series/Severance";
const NEXT_EPISODE = `${DETAIL} .hoard-episodes__cell:not(.is-watched)`;
const STATUS = `${DETAIL} .hoard-detail__status`;
/** The status label in English and German. */
const DROPPED = ["Dropped", "Abgebrochen"];
const HISTORY = `${DETAIL} .hoard-detail__history`;
const EXPECTED_CHANGES = ["Date Modified", "History", "Last Watched", "Seasons", "Status"];

/** The `Watched` range text of each season in the nested `Seasons` list, quotes stripped. */
const watchedPerSeason = (seasons) =>
    (seasons ?? "")
        .split(/\n\s*- /)
        .slice(1)
        .map((block) => /Watched:\s*"?([^"\n]*)"?/.exec(block)?.[1]?.trim() ?? "");

describe("statusEpisode", () => {
    it("ticks the next episode and drops the series; the note on disk changes in exactly five properties", async () => {
        const before = readNote(ID);
        expect(before.props.get("Status")).toBe("Watching");
        expect(watchedPerSeason(before.props.get("Seasons"))).toEqual(["1-9", "1-3"]);

        await openPanel();
        await click(await scrollToCard(ID));
        await waitForSelector(`${DETAIL} .hoard-episodes__cell`);
        await shot("statusEpisode", "open");

        await click(NEXT_EPISODE);
        const cell = await browser.execute((sel) => window.document.querySelectorAll(sel)[3]?.textContent ?? "", `${DETAIL} .hoard-episodes__season:nth-child(2) .hoard-episodes__cell`);
        expect(cell).toBe("✓");
        await shot("statusEpisode", "episode");
        await until("Season 2 watched 1-4 on disk", () => watchedPerSeason(readNote(ID).props.get("Seasons"))[1] === "1-4");
        await until("a watched line in History on disk", () => (readNote(ID).props.get("History") ?? "").includes("watched · S"));
        await until("history section filled in the detail view", () =>
            browser.execute(
                (sel) => {
                    const host = window.document.querySelector(sel);
                    return !!host && !host.classList.contains("is-empty") && host.querySelectorAll(".hoard-detail__history-row").length > 0;
                },
                HISTORY,
            ),
        );

        await click(STATUS);
        await until("status menu", () => mark(".menu .menu-item", DROPPED, "menu-pick"));
        await click("[data-hoard-smoke='menu-pick']");
        await until("Status: Dropped on disk", () => readNote(ID).props.get("Status") === "Dropped");
        await until("menu gone after the pick", async () => (await count(".menu, .suggestion-bg")) === 0, 2000);
        await shot("statusEpisode", "status");
        await click(`${HISTORY} summary`);
        await until("history open", () => browser.execute((sel) => !!window.document.querySelector(sel)?.open, `${HISTORY} details`));
        await browser.execute((sel) => window.document.querySelector(sel)?.scrollIntoView({ block: "center" }), HISTORY);
        await shot("statusEpisode", "history");

        const after = readNote(ID);
        expect(changedKeys(before.props, after.props)).toEqual(EXPECTED_CHANGES);
        expect(watchedPerSeason(after.props.get("Seasons"))).toEqual(["1-9", "1-4"]);
        expect(after.props.has("Progress")).toBe(false);
        expect(after.body).toBe(before.body);
    });
});
