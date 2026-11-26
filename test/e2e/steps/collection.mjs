// Step "collection": the footer of a film's detail view has the collection button. Without a TMDB key it looks disabled,
// and a click says why in a notice instead of opening the dialog. With a key, The Matrix knows its collection: the
// button counts the missing parts, the dialog lists every part, and a picked missing part is added as a new film note.
// Notes the step adds are removed at the end.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { assert, VAULT_PATH } from "../../../scripts/lib/cli.mjs";
import { DETAIL, closePanel, count, hasKey, noticeShown, openDetail, removeNote, skipped, sleep, until } from "../entries.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Movie/The Matrix";
const BUTTON = `${DETAIL} .hoard-collection-button`;
const DIALOG = ".modal .hoard-collection";
/** detail.collection.noKey in English and German. */
const NO_KEY = ["Collections need a TMDB key", "Filmreihen brauchen einen TMDB-Key"];

const films = () => readdirSync(join(VAULT_PATH, "Hoard", "Movie")).filter((f) => f.endsWith(".md"));

async function withoutKey(ctx) {
    await waitForSelector(`${BUTTON}[aria-disabled='true']`);
    ctx.shot("disabled");
    await click(BUTTON);
    await until("notice about the TMDB key", () => noticeShown(NO_KEY));
    assert(count(DIALOG) === 0, "the dialog does not open without a key");
    ctx.shot("notice");
}

async function withKey(ctx) {
    await waitForSelector(`${BUTTON}:not([aria-disabled])`, 40000);
    await click(BUTTON);
    await waitForSelector(DIALOG, 15000);
    await until("parts listed", () => count(`${DIALOG} .hoard-collection__grid > *`) >= 4);
    const missing = count(`${DIALOG} .hoard-collection__part--missing`);
    assert(missing >= 1 && missing === count(`${DIALOG} .hoard-collection__grid > *`) - 1, `only The Matrix is in the library (missing ${missing})`);
    await sleep(500);
    ctx.shot("dialog");
    const before = films();
    await click(`${DIALOG} .hoard-collection__part--missing`);
    await click(`${DIALOG} .hoard-collection__add`);
    const added = await until("a part added as a film", () => {
        const now = films().filter((f) => !before.includes(f));
        return now.length === 1 ? now : null;
    }, 30000);
    await until("part no longer missing", () => count(`${DIALOG} .hoard-collection__part--missing`) === missing - 1, 15000);
    ctx.shot("added");
    return added.map((f) => `Movie/${f.slice(0, -3)}`);
}

async function run(ctx) {
    const tmdbKey = await hasKey("TMDB");
    let added = [];
    try {
        await openDetail(ID);
        if (tmdbKey) added = await withKey(ctx);
        else {
            await withoutKey(ctx);
            skipped(ctx, "collection", "collection dialog");
        }
    } finally {
        await closeModals();
        closePanel();
        for (const id of added) await removeNote(id);
    }
}

export const collectionStep = { name: "collection", run };
