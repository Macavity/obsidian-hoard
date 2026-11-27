// Port of test/e2e/steps/favorite.mjs: the heart in the detail view's footer and the card's ⋮ menu each mark a title as
// favourite and take it back. On disk only Favorite and Date Favorited change (Date Modified stays), and taking it back
// leaves the note byte-identical. A favourite shows the heart in its card's corner and stands on the Favorites shelf. At
// phone width the footer with the heart stays inside the dialog. No restore: every variant has its own vault copy.
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { changedKeys, count, DETAIL, gone, mark, readNote } from "../entries.mjs";
import { gridCard, openLibrary, shelves } from "../library.mjs";
import { shot, sleep, until } from "../support.mjs";
import { click, closeModals, waitForSelector } from "../ui.mjs";

const STEP = "favorite";
const ID = "Movie/Unseen";
const HEART = `${DETAIL} .hoard-detail__favorite`;
const ADD = ["Add to favorites", "Zu Favoriten hinzufügen"];
const REMOVE = ["Remove from favorites", "Aus Favoriten entfernen"];

const onShelf = async () => (await shelves()).find((s) => s.id === "favorites")?.strip.includes(ID) ?? false;

/** The note holds the favourite (`on`) or is as it was. */
async function untilOnDisk(before, on) {
    if (on) {
        await until("Favorite: true on disk", () => readNote(ID).props.get("Favorite") === "true", 15000);
        expect(changedKeys(before.props, readNote(ID).props)).toEqual(["Date Favorited", "Favorite"]);
        expect(readNote(ID).body).toBe(before.body);
    } else {
        await until("note back as it was", () => readNote(ID).text === before.text, 15000);
    }
}

/** The footer and its heart lie inside the dialog; nothing in it runs off sideways. */
async function checkFooter() {
    const r = await browser.execute(() => {
        const doc = window.document;
        const modal = doc.querySelector(".modal").getBoundingClientRect();
        const footer = doc.querySelector(".modal .hoard-detail__footer");
        const out = [...footer.querySelectorAll("button")]
            .filter((b) => {
                const x = b.getBoundingClientRect();
                return x.width > 0 && (x.left < modal.left - 1 || x.right > modal.right + 1);
            })
            .map((b) => b.className);
        return { out, scroll: footer.scrollWidth, client: footer.clientWidth };
    });
    expect(r.out).toEqual([]);
    expect(r.scroll).toBeLessThanOrEqual(r.client + 1);
}

async function viaMenu(before, labels, on) {
    const card = await gridCard(ID);
    await click(`${card} .hoard-card__menu-btn`);
    await until("card menu", () => mark(".hoard-card-menu__item", labels, "fav-item"));
    await shot(STEP, on ? "menu-add" : "menu-remove");
    await click("[data-hoard-smoke='fav-item']");
    await untilOnDisk(before, on);
    if (on) {
        await until("corner heart and Favorites shelf", async () => (await count(`${card} .hoard-card__corner`)) === 1 && (await onShelf()));
        await sleep(300);
        await shot(STEP, "favorite");
    }
}

describe("favorite", () => {
    let before;

    it("the detail view's heart marks and unmarks the favourite", async () => {
        before = readNote(ID);
        expect(before.props.has("Favorite")).toBe(false);

        await openLibrary();
        await click(await gridCard(ID));
        await waitForSelector(HEART);
        await checkFooter();
        await shot(STEP, "detail-off");
        await click(HEART);
        await untilOnDisk(before, true);
        await until("heart active", () => browser.execute((sel) => window.document.querySelector(sel).classList.contains("is-active"), HEART));
        await shot(STEP, "detail-on");
        await click(HEART);
        await untilOnDisk(before, false);
        await closeModals();
        await until("detail closed", () => gone(DETAIL));
    });

    it("the card menu marks the favourite and takes it back", async () => {
        await viaMenu(before, ADD, true);
        await viaMenu(before, REMOVE, false);
        await until("off the Favorites shelf again", async () => !(await onShelf()));
    });
});
