// Step "comicsTab": the Hoard view has the tabs Watchlist, Comics and Books. Switching to Comics shows the eleven comics of the
// test vault (cards, the favourite's heart, progress texts of both modes); the tab open last is kept: after the plugin
// reloads, the view opens on Comics, and after a switch back it opens on the Watchlist. Looking at the tabs changes no note.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { count, texts } from "../entries.mjs";
import { ALL_COMICS, ALL_TITLES, countLine, openLibrary, ownChanges, reloadPlugin, selectTab, snapshot, untilCount } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";

const STEP = "comicsTab";

const activeTab = () => browser.execute(() => window.document.querySelector(".hoard-view-tabs__tab.is-active")?.textContent.trim() ?? "");

/** The progress text of the card of `id` (the first one, however many shelves show it). */
const progressOf = async (id) => (await texts(`[data-id='${id}'] .hoard-card__progress-text`))[0] ?? "";

describe(STEP, () => {
    /** Every note before the spec: none may change. */
    let before;

    it("starts on the Watchlist with three tabs", async () => {
        before = snapshot();
        await openLibrary();
        expect(await count(".hoard-view-tabs__tab")).toBe(3);
        expect(await activeTab()).toBe("Watchlist");
        expect(await countLine()).toBe(ALL_TITLES);
        await shot(STEP, "watchlist");
    });

    it("the Comics tab shows the comics with heart and both progress modes", async () => {
        await selectTab("comics");
        await untilCount(ALL_COMICS, "comics on the count line");
        expect(await activeTab()).toBe("Comics");
        await until("a favourite's heart on a comic card", async () => (await count("[data-id='Comics/Favourite Comic'] .hoard-card__corner")) > 0);
        const progress = (await Promise.all(["Comics/Ember Road", "Comics/Endless Tide", "Comics/Paper Lanterns"].map(progressOf))).join(" | ");
        // progress texts of both modes and an unknown total
        expect(progress).toMatch(/12\s*\/\s*40/);
        expect(progress).toMatch(/\b57\b/);
        expect(progress).toMatch(/\b2\s*\/\s*3\b/);
        await sleep(500);
        await shot(STEP, "comics");
        await shot(STEP, "comics-cards-pr");
    });

    it("the open tab is kept on the device", async () => {
        await reloadPlugin();
        await untilCount(ALL_COMICS, "comics again after the reload");
        expect(await activeTab()).toBe("Comics");
        await shot(STEP, "comics-after-reload");

        await selectTab("watchlist");
        await untilCount(ALL_TITLES, "watchlist after the switch back");
        await reloadPlugin();
        await untilCount(ALL_TITLES, "watchlist again after the reload");
        expect(await activeTab()).toBe("Watchlist");
        await shot(STEP, "watchlist-after-reload");
    });

    it("changed no note", () => {
        expect(ownChanges(before, snapshot())).toEqual([]);
    });
});
