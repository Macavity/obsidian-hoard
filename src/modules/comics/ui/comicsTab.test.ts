import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import { cardTitles, click, memStore, Source, stubLayout, unstubLayout, untick } from "../../../../test/helpers/listTabHarness";
import { ListTab } from "../../../design-system/ListTab";
import { ListStateStore } from "../../../shared/listing/ListStateStore";
import { COMIC_LIST_STATE } from "../domain/listConfig";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { shownAuthor } from "../domain/shown";
import type { ComicRefreshOutcome } from "../services/ComicRefreshService";
import { type ComicsOpeners, type ComicsTabSettings, comicsBulk, comicsTabSpec } from "./comicsTab";

const SETTINGS: ComicsTabSettings = {
    comicStatusColors: { "Reading": "#1", "Plan to read": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
    typeColors: { Movie: "#m", Series: "#s", Anime: "#a", Comics: "#c", Books: "#b" },
    ratingTiers: [1, 2, 3, 4, 5].map((n) => ({ label: `T${n}`, color: `#t${n}` })),
    cardSize: 0,
    cardSizePhone: 0,
    cardTextStyle: "inside",
};

/** Every shelf off: one flat grid. */
const FLAT = COMIC_LIST_STATE.registry.ids.map((id) => ({ id, enabled: false }));

const tabs: ListTab<ComicEntry, { id: string }>[] = [];

function mountComicsTab(list: ComicEntry[], opts: { stored?: unknown; phone?: boolean; openers?: Partial<ComicsOpeners>; authors?: (e: ComicEntry) => string[]; sources?: false } = {}) {
    const entries = new Source<ComicEntry[]>(list);
    const read = { list: () => entries.value, get: (id: string) => entries.value.find((e) => e.id === id), onChange: (cb: () => void) => entries.onChange(cb) };
    const writer = {
        save: vi.fn((_before: ComicEntry, after: ComicEntry, _opts?: { bulk?: boolean }) => Promise.resolve({ id: after.id, ok: true })),
        remove: vi.fn((_id: string) => Promise.resolve()),
    };
    const opened = { detail: vi.fn(), favorite: vi.fn(), help: vi.fn(), shelves: vi.fn() };
    const openers: ComicsOpeners = {
        openDetail: opened.detail,
        toggleFavorite: opened.favorite,
        openSearchHelp: opened.help,
        openShelfCustomize: opened.shelves,
        ...opts.openers,
    };
    const store = memStore(COMIC_LIST_STATE.storeKey, opts.stored ?? { layout: FLAT });
    const bulk = comicsBulk(read, writer, () => Promise.resolve(true), () => new Date("2026-11-26T10:00:00.000Z"));
    const settings = { get: () => SETTINGS, onChange: () => () => undefined };
    const sourcesChanged = new Source<number>(0);
    const sources = {
        authorOf: opts.authors ?? ((e: ComicEntry) => shownAuthor(e)),
        queueCover: vi.fn(),
        refreshCover: vi.fn((_id: string) => Promise.resolve<ComicRefreshOutcome>("found")),
        onChange: (cb: () => void) => sourcesChanged.onChange(cb),
    };
    const spec = comicsTabSpec(read, settings, openers, new ListStateStore(store, COMIC_LIST_STATE), bulk, opts.sources === false ? undefined : sources);
    const host = document.body.createDiv();
    const tab = new ListTab(host, spec, () => opts.phone ?? false);
    tabs.push(tab);
    return { host, tab, writer, entries, opened, store, sources, sourcesChanged };
}

function excludeStatus(host: HTMLElement, label: string): void {
    click(host.querySelector(".hoard-list__filters"));
    untick(label);
    click(document.body.querySelector(".hoard-filter-panel__apply"));
}

async function bulkStatus(host: HTMLElement, ids: readonly string[], status: string): Promise<void> {
    click(host.querySelector(".hoard-list__select"));
    for (const id of ids) click(host.querySelector(`.hoard-card[data-id="${id}"]`));
    const select = host.querySelector<HTMLSelectElement>(".hoard-action-bar__status");
    if (!select) throw new Error("no status select");
    select.value = status;
    select.dispatchEvent(new Event("change"));
    await vi.waitFor(() => expect(Notice.shown).not.toEqual([]));
}

beforeEach(() => {
    stubLayout();
    Notice.shown.length = 0;
});

afterEach(() => {
    for (const tab of tabs.splice(0)) tab.destroy();
    document.body.empty();
    unstubLayout();
});

describe("comics tab", () => {
    it("lists the comics, filters by status and sets a bulk status through the rules", async () => {
        const { host, tab, writer } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A", status: "Reading" }), fakeComic({ id: "Comics/B", name: "B", status: "Dropped" })]);
        expect(cardTitles(host)).toEqual(["A", "B"]);
        excludeStatus(host, "Dropped");
        expect(cardTitles(host)).toEqual(["A"]);
        await bulkStatus(host, ["Comics/A"], "Completed");
        expect(writer.save).toHaveBeenCalledWith(
            expect.objectContaining({ id: "Comics/A" }),
            expect.objectContaining({ status: "Completed", lastRead: "2026-11-26T10:00:00.000Z" }),
            { bulk: true },
        );
        tab.destroy();
    });

    it("offers the pickable comic statuses in the action bar and deletes through the writer", async () => {
        const { host, writer } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A" })]);
        click(host.querySelector(".hoard-list__select"));
        click(host.querySelector('.hoard-card[data-id="Comics/A"]'));
        const options = Array.from(host.querySelector<HTMLSelectElement>(".hoard-action-bar__status")?.options ?? [], (o) => o.value);
        expect(options).toEqual(["", "Reading", "Plan to read", "Completed", "Dropped"]);
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Deleted 1 title."]));
        expect(writer.remove).toHaveBeenCalledWith("Comics/A");
    });

    it("renders no + and no Edit until they are wired, and toggles the favourite from the card menu", () => {
        const { host, opened } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A", favorite: true })]);
        expect(host.querySelector(".hoard-list__add")).toBeNull();
        click(host.querySelector(".hoard-card__menu-btn"));
        const items = Array.from(host.querySelectorAll(".hoard-card-menu__item"));
        expect(items.map((el) => el.textContent)).toEqual(["Remove from favorites", "Refresh cover"]);
        click(items[0]);
        expect(opened.favorite).toHaveBeenCalledWith("Comics/A");
    });

    it("renders + and Edit once the openers have them", () => {
        const add = vi.fn();
        const edit = vi.fn();
        const { host } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A" })], { openers: { openAdd: add, openEdit: edit } });
        click(host.querySelector(".hoard-list__add"));
        expect(add).toHaveBeenCalledOnce();
        expect(host.querySelector(".hoard-list__add")?.textContent).toBe("Add comic");
        click(host.querySelector(".hoard-card__menu-btn"));
        click(host.querySelector(".hoard-card-menu__item"));
        expect(edit).toHaveBeenCalledWith("Comics/A");
    });

    it("refreshes the cover from the card menu with a notice, and asks for the cover of a card without one", async () => {
        const { host, sources } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A" }), fakeComic({ id: "Comics/B", name: "B", cover: "https://img.example/b.jpg" })]);
        expect(sources.queueCover.mock.calls).toEqual([["Comics/A"]]);
        click(host.querySelector(".hoard-card__menu-btn"));
        const refresh = Array.from(host.querySelectorAll(".hoard-card-menu__item")).find((el) => el.textContent === "Refresh cover");
        click(refresh);
        expect(sources.refreshCover).toHaveBeenCalledWith("Comics/A");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Cover updated."]));
    });

    it("redraws with the cached authors when the source data changes", () => {
        let cached = ["Old"];
        const { host, sourcesChanged } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A" })], { authors: () => cached });
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Old");
        cached = ["New"];
        sourcesChanged.set(1);
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("New");
    });

    it("shows the note's authors and offers the cover refresh without sources", async () => {
        const { host } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A", author: ["Note"] })], { sources: false });
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Note");
        click(host.querySelector(".hoard-card__menu-btn"));
        click(Array.from(host.querySelectorAll(".hoard-card-menu__item")).find((el) => el.textContent === "Refresh cover"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["This comic has no MAL, Comic Vine or Wikidata id to look it up with."]));
    });

    it("shows its own empty state", () => {
        const { host } = mountComicsTab([]);
        expect(host.querySelector(".hoard-list__empty-text")?.textContent).toBe("No comics match your filters");
        expect(host.querySelector(".hoard-list__empty-icon")?.getAttribute("data-icon")).toBe("book-open");
    });

    it("shows progress text and author on the card, and opens the detail on a click", () => {
        const { host, opened } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A", chaptersRead: 5, totalChapters: 10 })], { authors: () => ["Chugong"] });
        expect(host.querySelector(".hoard-card__progress-text")?.textContent).toBe("Ch. 5/10");
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Chugong");
        click(host.querySelector(".hoard-card"));
        expect(opened.detail).toHaveBeenCalledWith("Comics/A");
    });

    it("searches the shown authors and opens the search help with the comic fields", () => {
        const { host, tab, opened } = mountComicsTab([fakeComic({ id: "Comics/A", name: "A", author: ["Chugong"] }), fakeComic({ id: "Comics/B", name: "B" })]);
        tab.searchFor("author:chugong");
        expect(cardTitles(host)).toEqual(["A"]);
        click(host.querySelector(".hoard-search__help"));
        const [texts, fields] = opened.help.mock.calls[0] as [{ searches: string }, { name: string }[]];
        expect(texts.searches).toBe("The comics search");
        expect(fields.map((f) => f.name)).toEqual(["title", "author", "category", "platform", "year", "rating", "chapters"]);
    });

    it("sorts by author with the shown authors, ties by title", () => {
        const stored = { layout: FLAT, sort: { key: "author", dir: "asc", secondKey: null, secondDir: "asc" } };
        const list = [fakeComic({ id: "Comics/C", name: "C", author: ["Zed"] }), fakeComic({ id: "Comics/B", name: "B" }), fakeComic({ id: "Comics/A", name: "A", author: ["Zed"] })];
        const { host } = mountComicsTab(list, { stored });
        expect(cardTitles(host)).toEqual(["A", "C", "B"]);
    });

    it("offers status, rating and category filters with the comic statuses", () => {
        const { host } = mountComicsTab([fakeComic({ category: ["Isekai"], platform: ["Tapas"], rating: 4 })]);
        click(host.querySelector(".hoard-list__filters"));
        const rows = Array.from(document.body.querySelectorAll(".hoard-filter-panel__row"), (r) => r.textContent);
        expect(rows).toEqual(expect.arrayContaining(["Reading", "Plan to read", "✦ Recently arrived", "4★", "Empty", "Isekai", "No category", "Tapas", "No platform"]));
        expect(rows).not.toContain("Movie");
    });

    it("shows the comic rows in the list view, title and status on the phone", () => {
        const comic = fakeComic({ id: "Comics/A", name: "A", author: ["Chugong"], rating: 4, status: "Reading", chaptersRead: 5, totalChapters: 10 });
        const { host } = mountComicsTab([comic], { stored: { view: "list" } });
        const head = (h: HTMLElement): string[] => Array.from(h.querySelectorAll(".hoard-row-table__head-cell"), (c) => c.textContent ?? "");
        expect(head(host)).toEqual(["Title", "Author", "Rating", "Status"]);
        const row = host.querySelector(".hoard-row");
        expect(row?.querySelector(".hoard-list__row-title")?.textContent).toBe("A");
        expect(row?.querySelector(".hoard-list__row-note")?.textContent).toBe("Ch. 5/10");
        expect(row?.querySelector(".hoard-row-table__cell--author")?.textContent).toBe("Chugong");
        expect(row?.querySelector(".hoard-row-table__cell--rating")?.textContent).toBe("★ 4/5");
        expect(row?.querySelector(".hoard-row-table__cell--status")?.textContent).toBe("Reading");
        expect(head(mountComicsTab([comic], { stored: { view: "list" }, phone: true }).host)).toEqual(["Title", "Status"]);
    });

    it("keeps its state under its own device key and offers the comic sort keys", () => {
        const { host, store } = mountComicsTab([fakeComic()]);
        click(host.querySelector(".hoard-list__view"));
        Menu.lastShown?.items[1]?.trigger();
        expect(store.stored()?.view).toBe("list");
        click(host.querySelector(".hoard-list__sort"));
        const options = Array.from(document.body.querySelectorAll<HTMLOptionElement>(".hoard-sort-popover__select option"), (o) => o.textContent);
        expect(options).toEqual(expect.arrayContaining(["Date added", "Author", "Progress", "Finished"]));
    });

    it("labels the shelves and the status buckets in the comics' words", () => {
        const layout = FLAT.map((s) => (s.id === "byStatus" || s.id === "recentlyRead" ? { ...s, enabled: true } : s));
        const { host } = mountComicsTab([fakeComic({ status: "Plan to read", lastRead: "2026-11-01T00:00:00.000Z" })], { stored: { layout } });
        const headers = Array.from(host.querySelectorAll(".hoard-shelf__header, .hoard-list__group-title"), (el) => el.textContent);
        expect(headers).toEqual(["Recently read (1)", "By status", "Plan to read (1)"]);
    });
});
