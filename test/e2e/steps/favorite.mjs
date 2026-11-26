// Step "favorite": the heart in the detail view's footer and the card's ⋮ menu each mark a title as favourite and take
// it back. On disk only Favorite and Date Favorited change (Date Modified stays), and taking it back leaves the note
// byte-identical. A favourite shows the heart in its card's corner and stands on the Favorites shelf. At phone width
// the footer with the heart stays inside the dialog.
import { assert, evalJs } from "../../../scripts/lib/cli.mjs";
import { changedKeys, count, DETAIL, gone, mark, readNote, sleep, until } from "../entries.mjs";
import { gridCard, openLibrary, resetListState, restore, shelves, snapshot } from "../library.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const ID = "Movie/Unseen";
const HEART = `${DETAIL} .hoard-detail__favorite`;
const ADD = ["Add to favorites", "Zu Favoriten hinzufügen"];
const REMOVE = ["Remove from favorites", "Aus Favoriten entfernen"];

/** The note holds the favourite (`on`) or is as it was. */
async function untilOnDisk(before, on) {
    if (on) {
        await until("Favorite: true on disk", () => readNote(ID).props.get("Favorite") === "true", 15000);
        const keys = changedKeys(before.props, readNote(ID).props);
        assert(JSON.stringify(keys) === JSON.stringify(["Date Favorited", "Favorite"]), `changed properties: ${keys.join(", ")}`);
        assert(readNote(ID).body === before.body, "note text changed");
    } else {
        await until("note back as it was", () => readNote(ID).text === before.text, 15000);
    }
}

/** The footer and its heart lie inside the dialog; nothing in it runs off sideways. */
function checkFooter() {
    const r = JSON.parse(evalJs(`(() => {
    const modal = document.querySelector('.modal').getBoundingClientRect();
    const footer = document.querySelector('.modal .hoard-detail__footer');
    const out = [...footer.querySelectorAll('button')].filter((b) => { const x = b.getBoundingClientRect(); return x.width > 0 && (x.left < modal.left - 1 || x.right > modal.right + 1); }).map((b) => b.className);
    return JSON.stringify({ out, scroll: footer.scrollWidth, client: footer.clientWidth });
})()`));
    assert(r.out.length === 0 && r.scroll <= r.client + 1, `footer fits the dialog (${JSON.stringify(r)})`);
}

async function viaDetail(ctx, before) {
    await click(await gridCard(ID));
    await waitForSelector(HEART);
    checkFooter();
    ctx.shot("detail-off");
    await click(HEART);
    await untilOnDisk(before, true);
    await until("heart active", () => evalJs(`String(document.querySelector(${JSON.stringify(HEART)}).classList.contains('is-active'))`) === "true");
    ctx.shot("detail-on");
    await click(HEART);
    await untilOnDisk(before, false);
    await closeModals();
    await until("detail closed", () => gone(DETAIL));
}

async function viaMenu(ctx, before, labels, on) {
    const card = await gridCard(ID);
    await click(`${card} .hoard-card__menu-btn`);
    await until("card menu", () => mark(".hoard-card-menu__item", labels, "fav-item"));
    ctx.shot(on ? "menu-add" : "menu-remove");
    await click("[data-hoard-smoke='fav-item']");
    await untilOnDisk(before, on);
    if (on) {
        await until("corner heart and Favorites shelf", () => count(`${card} .hoard-card__corner`) === 1 && shelves().find((s) => s.id === "favorites")?.strip.includes(ID));
        await sleep(300);
        ctx.shot("favorite");
    }
}

async function run(ctx) {
    const all = snapshot();
    const before = readNote(ID);
    assert(!before.props.has("Favorite"), `${ID} starts without Favorite`);
    try {
        await openLibrary();
        await viaDetail(ctx, before);
        await viaMenu(ctx, before, ADD, true);
        await viaMenu(ctx, before, REMOVE, false);
        await until("off the Favorites shelf again", () => !shelves().find((s) => s.id === "favorites")?.strip.includes(ID));
    } finally {
        await closeModals();
        await restore(all);
        await resetListState();
    }
}

export const favoriteStep = { name: "favorite", run };
