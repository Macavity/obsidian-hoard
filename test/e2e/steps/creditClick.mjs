// Step "creditClick": a director's name in the detail view (Alien's director override) closes the detail view and puts
// `director:"Name"` in the search box; the view then shows that one title. ✕ in the search box brings all back.
// Nothing of it touches a note.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { clickMarked, DETAIL, gone, mark, sleep, until } from "../entries.mjs";
import { ALL_TITLES, ownChanges, gridCard, openLibrary, resetListState, SEARCH, showSearch, snapshot, untilCount } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Movie/Alien";
const NAME = "Hand Written Director";

async function run(ctx) {
    const before = snapshot();
    try {
        await openLibrary();
        await click(await gridCard(ID));
        await waitForSelector(DETAIL);
        await until("director credit", () => mark(`${DETAIL} .hoard-credits__name-text`, [NAME], "credit"));
        ctx.shot("detail");
        await clickMarked("director credit", () => mark(`${DETAIL} .hoard-credits__name-text`, [NAME], "credit"), "[data-hoard-smoke='credit']");
        await until("detail closed", () => gone(DETAIL));
        await showSearch(ctx);
        const query = evalJs(`document.querySelector(${JSON.stringify(SEARCH)}).value`);
        assert(query === `director:"${NAME}"`, `search box holds ${query}`);
        await untilCount(1, "one title for the director");
        await sleep(300);
        ctx.shot("searched");
        await click(".hoard-search__clear");
        await untilCount(ALL_TITLES, "all titles after ✕");
        const changed = ownChanges(before, snapshot());
        if (changed.length > 0) ctx.fail(`notes changed: ${changed.join(", ")}`);
    } finally {
        await closeModals();
        await resetListState();
    }
}

export const creditClickStep = { name: "creditClick", run };
