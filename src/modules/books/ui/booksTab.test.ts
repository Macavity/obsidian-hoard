import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import { cardTitles, click, memStore, Source, stubLayout, unstubLayout } from "../../../../test/helpers/listTabHarness";
import { ListTab } from "../../../design-system/ListTab";
import { ListStateStore } from "../../../shared/listing/ListStateStore";
import { fakeBook } from "../domain/entryFakes";
import { BOOK_LIST_STATE } from "../domain/listConfig";
import type { BookEntry } from "../domain/model";
import { shownAuthor } from "../domain/shown";
import type { BookRefreshOutcome } from "../services/BookRefreshService";
import { type BooksOpeners, type BooksTabSettings, booksBulk, booksTabSpec } from "./booksTab";

const SETTINGS: BooksTabSettings = {
    comicStatusColors: { "Reading": "#1", "Plan to read": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
    typeColors: { Movie: "#m", Series: "#s", Anime: "#a", Comics: "#c", Books: "#b" },
    ratingTiers: [1, 2, 3, 4, 5].map((n) => ({ label: `T${n}`, color: `#t${n}` })),
    cardSize: 0,
    cardSizePhone: 0,
    cardTextStyle: "inside",
};

/** Every shelf off: one flat grid. */
const FLAT = BOOK_LIST_STATE.registry.ids.map((id) => ({ id, enabled: false }));

const tabs: ListTab<BookEntry, { id: string }>[] = [];

function mountBooksTab(list: BookEntry[], opts: { stored?: unknown; phone?: boolean; openers?: Partial<BooksOpeners>; authors?: (e: BookEntry) => string[]; sources?: false } = {}) {
    const entries = new Source<BookEntry[]>(list);
    const read = { list: () => entries.value, get: (id: string) => entries.value.find((e) => e.id === id), onChange: (cb: () => void) => entries.onChange(cb) };
    const writer = {
        save: vi.fn((_before: BookEntry, after: BookEntry, _opts?: { bulk?: boolean }) => Promise.resolve({ id: after.id, ok: true })),
        remove: vi.fn((_id: string) => Promise.resolve()),
    };
    const opened = { detail: vi.fn(), favorite: vi.fn(), help: vi.fn(), shelves: vi.fn() };
    const openers: BooksOpeners = {
        openDetail: opened.detail,
        toggleFavorite: opened.favorite,
        openSearchHelp: opened.help,
        openShelfCustomize: opened.shelves,
        ...opts.openers,
    };
    const store = memStore(BOOK_LIST_STATE.storeKey, opts.stored ?? { layout: FLAT });
    const bulk = booksBulk(read, writer, () => Promise.resolve(true), () => new Date("2026-11-26T10:00:00.000Z"));
    const settings = { get: () => SETTINGS, onChange: () => () => undefined };
    const sourcesChanged = new Source<number>(0);
    const sources = {
        authorOf: opts.authors ?? ((e: BookEntry) => shownAuthor(e)),
        queueCover: vi.fn(),
        refreshCover: vi.fn((_id: string) => Promise.resolve<BookRefreshOutcome>("found")),
        onChange: (cb: () => void) => sourcesChanged.onChange(cb),
    };
    const spec = booksTabSpec(read, settings, openers, new ListStateStore(store, BOOK_LIST_STATE), bulk, opts.sources === false ? undefined : sources);
    const host = document.body.createDiv();
    const tab = new ListTab(host, spec, () => opts.phone ?? false);
    tabs.push(tab);
    return { host, tab, writer, read, entries, opened, store, sources, sourcesChanged, spec };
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

describe("books tab", () => {
    it("exposes the book sort keys, the shelves and the pickable statuses", () => {
        const { spec } = mountBooksTab([]);
        expect(spec.sortKeys.map((k) => k.id)).toEqual(["dateAdded", "title", "author", "rating", "progress", "status", "started", "finished"]);
        expect(spec.shelves.registry.ids).toEqual(expect.arrayContaining(["recentlyRead", "byStatus", "byCategory"]));
        expect(spec.statuses.map((s) => s.value)).toEqual(["Reading", "Plan to read", "Completed", "Dropped"]);
    });

    it("sets a bulk status through changeStatus (stamps Last Read when newly completed)", async () => {
        const { host, writer } = mountBooksTab([fakeBook({ id: "Books/A", name: "A", status: "Reading" })]);
        await bulkStatus(host, ["Books/A"], "Completed");
        expect(writer.save).toHaveBeenCalledWith(
            expect.objectContaining({ id: "Books/A" }),
            expect.objectContaining({ status: "Completed", lastRead: "2026-11-26T10:00:00.000Z" }),
            { bulk: true },
        );
    });

    it("fails a bulk status the books do not know as a whole", async () => {
        const { writer, read } = mountBooksTab([]);
        const bulk = booksBulk(read, writer, () => Promise.resolve(true), () => new Date());
        expect(await bulk.setStatus(["a", "b"], "Watching")).toEqual({ done: 0, failed: 2, failedIds: ["a", "b"] });
    });

    it("deletes through the writer", async () => {
        const { host, writer } = mountBooksTab([fakeBook({ id: "Books/A", name: "A" })]);
        click(host.querySelector(".hoard-list__select"));
        click(host.querySelector('.hoard-card[data-id="Books/A"]'));
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Deleted 1 title."]));
        expect(writer.remove).toHaveBeenCalledWith("Books/A");
    });

    it("renders no + and no Edit until wired, and toggles the favourite from the card menu", () => {
        const { host, opened } = mountBooksTab([fakeBook({ id: "Books/A", name: "A", favorite: true })]);
        expect(host.querySelector(".hoard-list__add")).toBeNull();
        click(host.querySelector(".hoard-card__menu-btn"));
        const items = Array.from(host.querySelectorAll(".hoard-card-menu__item"));
        expect(items.map((el) => el.textContent)).toEqual(["Remove from favorites", "Refresh cover"]);
        click(items[0]);
        expect(opened.favorite).toHaveBeenCalledWith("Books/A");
    });

    it("renders + and Edit once the openers have them", () => {
        const add = vi.fn();
        const edit = vi.fn();
        const { host } = mountBooksTab([fakeBook({ id: "Books/A", name: "A" })], { openers: { openAdd: add, openEdit: edit } });
        click(host.querySelector(".hoard-list__add"));
        expect(add).toHaveBeenCalledOnce();
        expect(host.querySelector(".hoard-list__add")?.textContent).toBe("Add book");
        click(host.querySelector(".hoard-card__menu-btn"));
        click(host.querySelector(".hoard-card-menu__item"));
        expect(edit).toHaveBeenCalledWith("Books/A");
    });

    it("refreshes the cover from the card menu with a notice, and asks for the cover of a card without one", async () => {
        const { host, sources } = mountBooksTab([fakeBook({ id: "Books/A", name: "A" }), fakeBook({ id: "Books/B", name: "B", cover: "https://img.example/b.jpg" })]);
        expect(sources.queueCover.mock.calls).toEqual([["Books/A"]]);
        click(host.querySelector(".hoard-card__menu-btn"));
        click(Array.from(host.querySelectorAll(".hoard-card-menu__item")).find((el) => el.textContent === "Refresh cover"));
        expect(sources.refreshCover).toHaveBeenCalledWith("Books/A");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Cover updated."]));
    });

    it("redraws with the cached authors when the source data changes", () => {
        let cached = ["Old"];
        const { host, sourcesChanged } = mountBooksTab([fakeBook({ id: "Books/A", name: "A" })], { authors: () => cached });
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Old");
        cached = ["New"];
        sourcesChanged.set(1);
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("New");
    });

    it("shows the note's authors and says a lookup is impossible without sources", async () => {
        const { host } = mountBooksTab([fakeBook({ id: "Books/A", name: "A", author: ["Note"] })], { sources: false });
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Note");
        click(host.querySelector(".hoard-card__menu-btn"));
        click(Array.from(host.querySelectorAll(".hoard-card-menu__item")).find((el) => el.textContent === "Refresh cover"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["This book has no ISBN or Open Library id to look it up with."]));
    });

    it("shows its own empty state", () => {
        const { host } = mountBooksTab([]);
        expect(host.querySelector(".hoard-list__empty-text")?.textContent).toBe("No books match your filters");
        expect(host.querySelector(".hoard-list__empty-icon")?.getAttribute("data-icon")).toBe("book");
    });

    it("shows the pages on the card and opens the detail on a click", () => {
        const { host, opened } = mountBooksTab([fakeBook({ id: "Books/A", name: "A", pagesRead: 120, totalPages: 300 })], { authors: () => ["Herbert"] });
        expect(host.querySelector(".hoard-card__progress-text")?.textContent).toBe("p. 120/300");
        expect(host.querySelector(".hoard-card__subtitle")?.textContent).toBe("Herbert");
        click(host.querySelector(".hoard-card"));
        expect(opened.detail).toHaveBeenCalledWith("Books/A");
    });

    it("searches the shown authors and opens the search help with the book fields", () => {
        const { host, tab, opened } = mountBooksTab([fakeBook({ id: "Books/A", name: "A", author: ["Herbert"] }), fakeBook({ id: "Books/B", name: "B" })]);
        tab.searchFor("author:herbert");
        expect(cardTitles(host)).toEqual(["A"]);
        click(host.querySelector(".hoard-search__help"));
        const [texts, fields] = opened.help.mock.calls[0] as [{ searches: string }, { name: string }[]];
        expect(texts.searches).toBe("The books search");
        expect(fields.map((f) => f.name)).toEqual(["title", "author", "category", "platform", "year", "rating", "pages"]);
    });

    it("sorts by author with the shown authors, ties by title", () => {
        const stored = { layout: FLAT, sort: { key: "author", dir: "asc", secondKey: null, secondDir: "asc" } };
        const list = [fakeBook({ id: "Books/C", name: "C", author: ["Zed"] }), fakeBook({ id: "Books/B", name: "B" }), fakeBook({ id: "Books/A", name: "A", author: ["Zed"] })];
        const { host } = mountBooksTab(list, { stored });
        expect(cardTitles(host)).toEqual(["A", "C", "B"]);
    });

    it("offers status, rating, category and platform filters with the book statuses", () => {
        const { host } = mountBooksTab([fakeBook({ category: ["Sci-Fi"], platform: ["Print"], rating: 4 })]);
        click(host.querySelector(".hoard-list__filters"));
        const rows = Array.from(document.body.querySelectorAll(".hoard-filter-panel__row"), (r) => r.textContent);
        expect(rows).toEqual(expect.arrayContaining(["Reading", "Plan to read", "4★", "Empty", "Sci-Fi", "No category", "Print", "No platform"]));
    });

    it("shows the book rows in the list view, title and status on the phone", () => {
        const book = fakeBook({ id: "Books/A", name: "A", author: ["Herbert"], rating: 4, status: "Reading", pagesRead: 120, totalPages: 300 });
        const { host } = mountBooksTab([book], { stored: { view: "list" } });
        const head = (h: HTMLElement): string[] => Array.from(h.querySelectorAll(".hoard-row-table__head-cell"), (c) => c.textContent ?? "");
        expect(head(host)).toEqual(["Title", "Author", "Rating", "Status"]);
        const row = host.querySelector(".hoard-row");
        expect(row?.querySelector(".hoard-list__row-title")?.textContent).toBe("A");
        expect(row?.querySelector(".hoard-list__row-note")?.textContent).toBe("p. 120/300");
        expect(row?.querySelector(".hoard-row-table__cell--author")?.textContent).toBe("Herbert");
        expect(row?.querySelector(".hoard-row-table__cell--rating")?.textContent).toBe("★ 4/5");
        expect(row?.querySelector(".hoard-row-table__cell--status")?.textContent).toBe("Reading");
        expect(head(mountBooksTab([book], { stored: { view: "list" }, phone: true }).host)).toEqual(["Title", "Status"]);
    });

    it("keeps its state under its own device key", () => {
        const { host, store } = mountBooksTab([fakeBook()]);
        click(host.querySelector(".hoard-list__view"));
        Menu.lastShown?.items[1]?.trigger();
        expect(store.stored()?.view).toBe("list");
    });

    it("labels the shelves and the status buckets in the books' words", () => {
        const layout = FLAT.map((s) => (s.id === "byStatus" || s.id === "recentlyRead" ? { ...s, enabled: true } : s));
        const { host } = mountBooksTab([fakeBook({ status: "Plan to read", lastRead: "2026-11-01T00:00:00.000Z" })], { stored: { layout } });
        const headers = Array.from(host.querySelectorAll(".hoard-shelf__header, .hoard-list__group-title"), (el) => el.textContent);
        expect(headers).toEqual(["Recently read (1)", "By status", "Plan to read (1)"]);
    });
});
