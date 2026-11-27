// Step "comicsTab": the Hoard view has the tabs Watchlist and Comics. Switching to Comics shows the eleven comics of the
// test vault (cards, the favourite's heart, progress texts of both modes); the tab open last is kept: after the plugin
// reloads, the view opens on Comics, and after a switch back it opens on the Watchlist. Looking at the tabs changes no note.
// The device state is seeded again at the end, which leaves the vault on the Watchlist tab.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { count, sleep, texts, until } from "../entries.mjs";
import { ALL_COMICS, ALL_TITLES, ownChanges, countLine, openLibrary, reloadPlugin, resetListState, selectTab, snapshot, untilCount } from "../library.mjs";
import { closeModals } from "../ui.mjs";

const activeTab = () => evalJs("document.querySelector('.hoard-view-tabs__tab.is-active')?.textContent.trim() ?? ''");

/** The progress text of the card of `id` (the first one, however many shelves show it). */
const progressOf = (id) => texts(`[data-id='${id}'] .hoard-card__progress-text`)[0] ?? "";

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        assert(count(".hoard-view-tabs__tab") === 2, `two tabs (${count(".hoard-view-tabs__tab")})`);
        assert(activeTab() === "Watchlist", `the view starts on the Watchlist (${activeTab()})`);
        assert(countLine() === ALL_TITLES, `watchlist count line ${countLine()}`);
        ctx.shot("watchlist");

        await selectTab("comics");
        await untilCount(ALL_COMICS, "comics on the count line");
        assert(activeTab() === "Comics", `Comics is the active tab (${activeTab()})`);
        await until("a favourite's heart on a comic card", () => count("[data-id='Comics/Favourite Comic'] .hoard-card__corner") > 0);
        const progress = ["Comics/Ember Road", "Comics/Endless Tide", "Comics/Paper Lanterns"].map(progressOf).join(" | ");
        assert(/12\s*\/\s*40/.test(progress) && /\b57\b/.test(progress) && /\b2\s*\/\s*3\b/.test(progress), `progress texts of both modes and an unknown total (${progress})`);
        await sleep(500);
        ctx.shot("comics");
        ctx.shot("comics-cards-pr");

        // the open tab is kept on the device
        await reloadPlugin();
        await untilCount(ALL_COMICS, "comics again after the reload");
        assert(activeTab() === "Comics", `the view reopens on Comics after a reload (${activeTab()})`);
        ctx.shot("comics-after-reload");

        await selectTab("watchlist");
        await untilCount(ALL_TITLES, "watchlist after the switch back");
        await reloadPlugin();
        await untilCount(ALL_TITLES, "watchlist again after the reload");
        assert(activeTab() === "Watchlist", `the view reopens on the Watchlist after a switch back (${activeTab()})`);
        ctx.shot("watchlist-after-reload");

        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const comicsTabStep = { name: "comicsTab", run };
