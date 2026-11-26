// Step "listView": the view button switches to the list. Desktop shows the columns Title, Priority, Started, Rating
// and Status, the phone only Title and Status. The table draws only the rows in view: scrolled through, it holds every
// title once. A title released three days ago (the step sets the date, then puts the note back) carries "Recently
// arrived". A row click opens the detail view of that title. Only the date the step set differs on disk.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { DETAIL, readNote, sleep, until } from "../entries.mjs";
import { ALL_TITLES, ownChanges, daysAgo, openLibrary, resetListState, restore, rowIds, shownColumns, snapshot, switchView, TABLE, untilCount, writeNote } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const FRESH = "Movie/Fresh Release";
const COLUMNS = {
    desktop: [
        ["Title", "Priority", "Started", "Rating", "Status"],
        ["Titel", "Priorität", "Begonnen", "Bewertung", "Status"],
    ],
    phone: [
        ["Title", "Status"],
        ["Titel", "Status"],
    ],
};

/** Scrolls the table until the row of `id` is drawn; returns its selector. */
async function rowOf(id) {
    const row = `${TABLE} .hoard-row[data-row-id='${id}']`;
    await until(`row ${id}`, () =>
        evalJs(`(() => {
    const t = document.querySelector('${TABLE}');
    if (t.querySelector(${JSON.stringify(row)})) return 'true';
    t.scrollTop = t.scrollTop + t.clientHeight >= t.scrollHeight - 1 ? 0 : t.scrollTop + t.clientHeight / 2;
    t.dispatchEvent(new Event('scroll'));
    return String(!!t.querySelector(${JSON.stringify(row)}));
})()`) === "true",
    );
    return row;
}

async function run(ctx) {
    const before = snapshot();
    try {
        const fresh = readNote(FRESH);
        await writeNote(FRESH, fresh.text.replace(/^Release Date: .*$/m, `Release Date: ${daysAgo(3)}`));
        const changed = ownChanges(before, snapshot());
        assert(JSON.stringify(changed) === JSON.stringify([FRESH]), `only ${FRESH} changed by the step (${changed.join(", ")})`);

        await openLibrary();
        await switchView(ctx, "list");
        await untilCount(ALL_TITLES);
        await sleep(300);
        ctx.shot("list");
        const columns = shownColumns();
        if (!COLUMNS[ctx.variant].some((c) => JSON.stringify(c) === JSON.stringify(columns))) ctx.fail(`columns ${columns.join(", ")}`);

        const ids = await rowIds();
        if (ids.length !== ALL_TITLES || new Set(ids).size !== ALL_TITLES) ctx.fail(`rows while scrolling: ${ids.length} (${new Set(ids).size} distinct)`);

        const row = await rowOf(FRESH);
        const arrived = evalJs(`document.querySelector(${JSON.stringify(`${row} .hoard-watchlist__row-arrived`)})?.textContent ?? ''`);
        if (!/Recently arrived|Gerade erschienen/.test(arrived)) ctx.fail(`no "Recently arrived" on ${FRESH} (${arrived})`);
        ctx.shot("arrived");

        await click(row);
        await waitForSelector(DETAIL);
        const title = evalJs("document.querySelector('.modal .hoard-detail__title-wrap')?.textContent.trim() ?? ''");
        assert(title.startsWith("Fresh Release"), `detail of ${FRESH} (${title})`);
        await sleep(300);
        ctx.shot("detail");
        await closeModals();
        const after = ownChanges(before, snapshot());
        if (JSON.stringify(after) !== JSON.stringify([FRESH])) ctx.fail(`notes changed: ${after.join(", ")}`);
    } finally {
        await closeModals();
        await restore(before);
        await resetListState();
    }
}

export const listViewStep = { name: "listView", run };
