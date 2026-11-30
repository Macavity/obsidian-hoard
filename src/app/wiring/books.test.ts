import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plugin as ObsidianPlugin } from "obsidian";
import { parse, stringify } from "yaml";
import { Notice, Plugin } from "../../../test/__mocks__/obsidian";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { memStore } from "../../../test/helpers/listTabHarness";
import { fakeBook } from "../../modules/books/domain/entryFakes";
import { BOOK_LIST_STATE } from "../../modules/books/domain/listConfig";
import { emptyBookSourceData } from "../../modules/books/domain/sourceData";
import { BooksWriter } from "../../modules/books/services/booksWriter";
import { ListStateStore } from "../../shared/listing/ListStateStore";
import { LocalStore } from "../../shared/storage/LocalStore";
import { HOARD_VIEW_TYPE, type HoardView } from "../HoardView";
import { addDialog, kindOfTab } from "./addDialog";
import { bookDetailSources, booksAddProvider, booksBulkOwner, booksOpeners, booksViewTab, bookTabSources, wireBooks } from "./books";
import { wireBookSources } from "./bookSources";
import { compose } from "./compose";
import { startSettings } from "./settings";

async function wire(files: Record<string, string> = {}) {
    const fake = createFakeApp(files);
    const settings = await startSettings(fake.app.vault, { parse, stringify }, () => undefined, vi.fn());
    const plugin = new Plugin();
    const wired = wireBooks(Object.assign(plugin, { app: fake.app }), settings, vi.fn());
    wired.reader.start();
    return { fake, settings, plugin, ...wired };
}

const DUNE = "---\nName: Dune\nStatus: Reading\n---\n";

afterEach(() => {
    document.body.empty();
    Notice.shown.length = 0;
    vi.restoreAllMocks();
});

describe("wireBooks", () => {
    it("reads Books/ only", async () => {
        const { reader } = await wire({ "Hoard/Books/Dune.md": DUNE, "Hoard/Comics/Solo.md": "---\nName: Solo\n---\n" });
        expect(reader.list().map((e) => e.id)).toEqual(["Books/Dune"]);
    });
});

describe("kindOfTab", () => {
    it("puts the books on top from the books tab, the comics from the comics tab, nothing from the watchlist", () => {
        expect(kindOfTab("books")).toBe("book");
        expect(kindOfTab("comics")).toBe("comic");
        expect(kindOfTab("watchlist")).toBeUndefined();
        expect(kindOfTab("toString")).toBeUndefined();
    });
});

describe("booksViewTab", () => {
    async function mounted() {
        const wired = await wire({ "Hoard/Books/Dune.md": DUNE });
        const flat = BOOK_LIST_STATE.registry.ids.map((id) => ({ id, enabled: false }));
        const state = new ListStateStore(memStore(BOOK_LIST_STATE.storeKey, { layout: flat }), BOOK_LIST_STATE);
        const { app } = wired.fake;
        const { reader, writer } = wired;
        const local = new LocalStore({ loadData: () => Promise.resolve(undefined), saveData: () => Promise.resolve() });
        await local.load();
        const sources = wireBookSources({ local, books: wired });
        const dialog = addDialog(app, [booksAddProvider(wired, wired.settings.settings, sources)], () => (id) => openers.openDetail(id), () => false);
        const openers = booksOpeners(app, reader, writer, wired.settings.settings, () => true, () => dialog("book"), sources);
        const tab = booksViewTab(app, reader, writer, wired.settings.settings, state, openers, sources);
        const host = document.body.createDiv();
        return { ...wired, sources, tab, host, view: tab.mount(host) };
    }

    it("is the Books tab with its books and a +; a card opens the detail view with its sources section", async () => {
        const { tab, host, view, sources } = await mounted();
        expect([tab.id, tab.label, tab.icon]).toEqual(["books", "Books", "book"]);
        expect(host.querySelector(".hoard-card__title")?.textContent).toBe("Dune");
        expect(host.querySelector(".hoard-list__add")).not.toBeNull();
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        expect(document.body.querySelector(".modal .hoard-detail__title")?.textContent).toBe("Dune");
        expect(document.body.textContent).toContain("No source id: this book is tracked by hand.");
        view.destroy();
        sources.stop();
        expect(host.childElementCount).toBe(0);
    });

    it("adds a book by hand behind + and opens its detail view", async () => {
        const { host, fake, view } = await mounted();
        host.querySelector<HTMLElement>(".hoard-list__add")?.click();
        Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-add-wizard__manual button")).find((b) => b.textContent === "Add Book by hand")?.click();
        const title = document.body.querySelector<HTMLInputElement>('.hoard-form [aria-label="Title"]');
        if (!title) throw new Error("no title field");
        title.value = "Emma";
        title.dispatchEvent(new Event("input"));
        document.body.querySelector<HTMLElement>(".hoard-form .mod-cta")?.click();
        await vi.waitFor(() => expect(fake.files.has("Hoard/Books/Emma.md")).toBe(true));
        await vi.waitFor(() => expect(document.body.querySelector(".hoard-detail__title")?.textContent).toBe("Emma"));
        view.destroy();
    });
});

describe("books missing data", () => {
    it("shows the icons in the tab's count line and in the detail view's title, each opening its dialog", async () => {
        const wired = await wire({ "Hoard/Books/Dune.md": DUNE });
        const { app } = wired.fake;
        const texts = { fillable: (n: number) => `fillable ${n}`, elsewhere: (n: number) => `elsewhere ${n}` };
        const listGaps = { counts: () => ({ fillable: 1, elsewhere: 0 }), onChange: () => () => undefined, open: vi.fn(), texts };
        const detailGaps = { counts: (id: string) => ({ fillable: id === "Books/Dune" ? 2 : 0, elsewhere: 0 }), onChange: () => () => undefined, open: vi.fn(), texts };
        const state = new ListStateStore(memStore(BOOK_LIST_STATE.storeKey, {}), BOOK_LIST_STATE);
        const openers = booksOpeners(app, wired.reader, wired.writer, wired.settings.settings, () => true, undefined, undefined, () => detailGaps);
        const host = document.body.createDiv();
        const view = booksViewTab(app, wired.reader, wired.writer, wired.settings.settings, state, openers, undefined, listGaps).mount(host);
        host.querySelector<HTMLElement>(".hoard-missing-icons__btn--fillable")?.click();
        expect(listGaps.open).toHaveBeenCalledOnce();
        host.querySelector<HTMLElement>(".hoard-card")?.click();
        const slot = document.body.querySelector(".modal .hoard-detail__title-slot");
        expect(slot?.querySelector(".hoard-missing-icons__btn--fillable")?.textContent).toContain("2");
        slot?.querySelector<HTMLElement>(".hoard-missing-icons__btn--fillable")?.click();
        expect(detailGaps.open).toHaveBeenCalledWith("Books/Dune");
        view.destroy();
    });
});

describe("bookTabSources", () => {
    it("shows the note's authors, else the cached ones of the book's work id, and follows the cache", () => {
        const data = { ...emptyBookSourceData(), authors: ["Cached"] };
        const listeners: ((key: string) => void)[] = [];
        const cache = { get: vi.fn((key: string) => (key === "openlibrary:OL1W" ? data : undefined)), onChange: (cb: (key: string) => void) => (listeners.push(cb), () => undefined) };
        const refresh = { queueCover: vi.fn(), refreshCover: vi.fn(() => Promise.resolve("found" as const)), refreshDue: vi.fn(), refreshEntry: vi.fn() };
        const tab = bookTabSources({ cache, refresh });
        expect(tab.authorOf(fakeBook({ openLibraryId: "OL1W", author: [] }))).toEqual(["Cached"]);
        expect(tab.authorOf(fakeBook({ openLibraryId: "OL1W", author: ["Note"] }))).toEqual(["Note"]);
        expect(tab.authorOf(fakeBook({ openLibraryId: "", url: "", author: [] }))).toEqual([]);
        const changed = vi.fn();
        tab.onChange(changed);
        listeners[0]?.("openlibrary:OL1W");
        expect(changed).toHaveBeenCalled();
        tab.queueCover("Books/A");
        void tab.refreshCover("Books/A");
        expect(refresh.queueCover).toHaveBeenCalledWith("Books/A");
        expect(refresh.refreshCover).toHaveBeenCalledWith("Books/A");
    });

    it("gives the detail view the cached authors and redraws it on a cache change", () => {
        const data = { ...emptyBookSourceData(), authors: ["Cached"] };
        const listeners: ((key: string) => void)[] = [];
        const cache = { get: () => data, onChange: (cb: (key: string) => void) => (listeners.push(cb), () => undefined) };
        const refresh = { queueCover: vi.fn(), refreshCover: vi.fn(), refreshDue: vi.fn(), refreshEntry: vi.fn() };
        const detail = bookDetailSources({ cache, refresh });
        expect(detail.authorOf(fakeBook({ openLibraryId: "OL1W", author: [] }))).toEqual(["Cached"]);
        const changed = vi.fn();
        detail.onSourcesChange?.(changed);
        listeners[0]?.("openlibrary:OL1W");
        expect(changed).toHaveBeenCalled();
    });
});

describe("booksBulkOwner", () => {
    const entries = [
        fakeBook({ id: "Books/Work", openLibraryId: "OL1W", url: "", isbn: "9780000000001", cover: "c.jpg", totalPages: 0 }),
        fakeBook({ id: "Books/Isbn", openLibraryId: "", url: "", isbn: "9780000000002", cover: "", totalPages: 300 }),
        fakeBook({ id: "Books/Gone", openLibraryId: "OL3W", url: "", cover: "c.jpg", totalPages: 0 }),
        fakeBook({ id: "Books/Bare", openLibraryId: "", url: "", isbn: "", totalPages: 0 }),
    ];
    const lastResult = (key: string, field: string) => (key === "openlibrary:OL3W" && field === "totals" ? "notfound" : key === "isbn:9780000000002" && field === "cover" ? "transient" : undefined);

    it("yields every book, those with a work id or an ISBN as asked, and their gaps classified by the cache's last checks", () => {
        const owner = booksBulkOwner({ list: () => entries }, { refreshEntry: vi.fn() }, { prune: vi.fn(), lastResult });
        expect(owner.ids()).toEqual(["Books/Work", "Books/Isbn", "Books/Gone", "Books/Bare"]);
        expect(owner.idsWithSource()).toEqual(["Books/Work", "Books/Isbn", "Books/Gone"]);
        expect(owner.gaps()).toEqual([
            { id: "Books/Work", gap: "totals", category: "fillable", reason: { kind: "never" } },
            { id: "Books/Isbn", gap: "cover", category: "fillable", reason: { kind: "retry" } },
            { id: "Books/Gone", gap: "totals", category: "elsewhere", reason: { kind: "manual" } },
        ]);
    });

    it("refreshes through the service and prunes all but the work and ISBN keys of the books there are", async () => {
        const refreshEntry = vi.fn(() => Promise.resolve("done" as const));
        const prune = vi.fn(() => Promise.resolve());
        const owner = booksBulkOwner({ list: () => entries }, { refreshEntry }, { prune, lastResult });
        await owner.refreshEntry("Books/Work");
        expect(refreshEntry).toHaveBeenCalledWith("Books/Work");
        await owner.prune();
        expect(prune).toHaveBeenCalledWith(new Set(["openlibrary:OL1W", "isbn:9780000000002", "openlibrary:OL3W"]));
    });
});

describe("compose with books", () => {
    const tabLabels = (view: HoardView): string[] => Array.from(view.contentEl.querySelectorAll(".hoard-view-tabs__tab"), (b) => b.textContent ?? "");
    const cardTitles = (view: HoardView): string[] => [...new Set(Array.from(view.contentEl.querySelectorAll(".hoard-card__title"), (c) => c.textContent ?? ""))];

    async function composed(files: Record<string, string>) {
        const fake = createFakeApp(files);
        const plugin = Object.assign(new Plugin(), { app: fake.app }) as unknown as ObsidianPlugin;
        await compose(plugin).unload();
        const view = (plugin as unknown as Plugin).views.get(HOARD_VIEW_TYPE)?.({}) as HoardView;
        await view.onOpen();
        return view;
    }

    it("keeps the watchlist and the comics usable when the books cannot be wired, with an empty books tab", async () => {
        vi.spyOn(BooksWriter.prototype, "start").mockImplementation(() => { throw new Error("broken"); });
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const view = await composed({ "Hoard/Movie/Heat.md": "---\nName: Heat\n---\n", "Hoard/Comics/Solo.md": "---\nName: Solo\n---\n", "Hoard/Books/Dune.md": DUNE });
        expect(error).toHaveBeenCalledWith("[Hoard] could not load the books", expect.any(Error));
        expect(Notice.shown).toEqual(["Hoard could not load its notes. See the developer console for details."]);
        expect(tabLabels(view)).toEqual(["Watchlist", "Comics", "Books"]);
        expect(cardTitles(view)).toEqual(["Heat"]);
        const tabs = view.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab");
        tabs[1]?.click();
        expect(cardTitles(view)).toEqual(["Solo"]);
        tabs[2]?.click();
        expect(view.contentEl.querySelector(".hoard-list__add")).toBeNull();
        expect(cardTitles(view)).toEqual([]);
        await view.onClose();
    });

    it("shows the books in their own tab after the comics", async () => {
        const view = await composed({ "Hoard/Books/Dune.md": DUNE });
        expect(tabLabels(view)).toEqual(["Watchlist", "Comics", "Books"]);
        view.contentEl.querySelectorAll<HTMLElement>(".hoard-view-tabs__tab")[2]?.click();
        expect(cardTitles(view)).toEqual(["Dune"]);
        await view.onClose();
    });
});
