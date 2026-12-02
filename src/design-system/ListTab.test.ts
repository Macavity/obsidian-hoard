import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../test/__mocks__/obsidian";
import { type FakeEntry, fakeEntry } from "../../test/helpers/fakeEntry";
import { cardTitles, click, memStore, Source, stubLayout, unstubLayout } from "../../test/helpers/listTabHarness";
import { t, type TranslationKey } from "../shared/i18n";
import { listChromeTexts } from "../shared/i18n/listChrome";
import { NO_FILTERS, type ListFilters } from "../shared/listing/listFilter";
import { withTitleTie } from "../shared/listing/listOrder";
import { ListStateStore, type ListStateSpec } from "../shared/listing/ListStateStore";
import { bucketsOf, commonStrips, type ShelfSpec } from "../shared/listing/shelves";
import type { BulkResult } from "../shared/services/bulkActions";
import { cardSizeToMinWidth } from "./CardGrid";
import { type ListGaps, ListTab, type ListTabSpec } from "./ListTab";
import { renderTitleCell } from "./ListView";

type Entry = FakeEntry & { type: string };
interface Row {
    id: string;
    title: string;
}

const strips = commonStrips<Entry>("recentlyUsed", () => "", "To be released");
const none = (): Entry[] => [];
const SHELVES: ShelfSpec<Entry> = {
    registry: { ids: ["favorites", "recentlyAdded", "byType"], defaultOff: [], exclusive: [] },
    strips: { favorites: strips["favorites"] ?? none, recentlyAdded: strips["recentlyAdded"] ?? none },
    groupings: { byType: (entries) => bucketsOf(["Movie", "Series"], entries, (e, key) => e.type === key) },
};
const STATE: ListStateSpec = {
    storeKey: "test",
    registry: SHELVES.registry,
    sortKeys: [{ id: "title", defaultDir: "asc" }],
    defaultSort: { key: "title", dir: "asc", secondKey: null, secondDir: "asc" },
};
const STATUSES = ["Watching", "Plan to watch", "Completed", "Dropped"].map((value) => ({ value, label: value }));

/** Every shelf off: one flat grid. */
const FLAT = SHELVES.registry.ids.map((id) => ({ id, enabled: false }));
const filters = (over: Partial<ListFilters>): ListFilters => ({ ...structuredClone(NO_FILTERS), ...over });

const tabs: { destroy(): void }[] = [];
const hosts: HTMLElement[] = [];

interface MountOptions {
    phone?: boolean;
    /** The stored list state; default: the flat grid. */
    stored?: unknown;
    /** The answer to the delete question; default yes. */
    confirm?: boolean;
    /** What a bulk action reports; default: all done. */
    bulkResult?: (ids: readonly string[]) => BulkResult;
    /** The owner offers no "+". */
    noAdd?: boolean;
    gaps?: ListGaps;
}

function texts(): ListTabSpec<Entry, Row>["texts"] {
    return {
        ...listChromeTexts(),
        add: "Add",
        empty: "Nothing",
        emptyList: "No rows",
        searchPlaceholder: "Search",
        rowsHint: "Hint",
        shelf: (id) => t(`list.shelves.${id}` as TranslationKey),
        shelfEmpty: (id) => `No ${id}`,
        bucket: (_shelf, key) => key,
    };
}

function mountTab(list: Entry[], opts: MountOptions = {}) {
    const entries = new Source<Entry[]>(list);
    const redraw = new Source(0);
    const opened = { detail: vi.fn(), add: vi.fn(), help: vi.fn(), shelves: vi.fn() };
    const store = memStore("test", opts.stored ?? { layout: FLAT });
    const result = opts.bulkResult ?? ((ids: readonly string[]) => ({ done: ids.length, failed: 0, failedIds: [] }));
    const bulk = {
        confirmDelete: vi.fn((_count: number, _hidden: number) => Promise.resolve(opts.confirm ?? true)),
        remove: vi.fn((ids: readonly string[]) => Promise.resolve(result(ids))),
        setStatus: vi.fn((ids: readonly string[], _status: string) => Promise.resolve(result(ids))),
    };
    const spec: ListTabSpec<Entry, Row> = {
        entries: { list: () => entries.value, onChange: (cb) => entries.onChange(cb) },
        state: new ListStateStore(store, STATE),
        shelves: SHELVES,
        search: (all, query) => (query.trim() ? new Set(all.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase())).map((e) => e.id)) : null),
        comparator: () => withTitleTie(() => 0),
        cards: {
            model: (e) => ({ id: e.id, title: e.name, year: "", coverUrl: e.cover, placeholderColor: "#000", ...(e.favorite ? { corner: { icon: "heart", label: "Favorite" } } : {}) }),
            menu: () => [],
            size: () => ({ minCardWidth: cardSizeToMinWidth(0), textStyle: "inside" }),
            emptyIcon: "box",
        },
        rows: {
            model: (e) => ({ id: e.id, title: e.name }),
            columns: () => [{ id: "title", label: "Title", width: "1fr" }],
            renderCell: (row, _column, cell) => renderTitleCell(cell, row.title, [], undefined),
        },
        filters: () => [],
        sortKeys: [{ id: "title", label: "Title", defaultDir: "asc" }],
        statuses: STATUSES,
        bulk,
        open: { detail: opened.detail, searchHelp: opened.help, shelfCustomize: opened.shelves, ...(opts.noAdd ? {} : { add: opened.add }) },
        texts: texts(),
        redrawOn: [(cb) => redraw.onChange(cb)],
        searchOn: [],
        ...(opts.gaps ? { gaps: opts.gaps } : {}),
    };
    const host = document.body.createDiv();
    hosts.push(host);
    const tab = new ListTab(host, spec, () => opts.phone ?? false);
    tabs.push(tab);
    return { tab, host, entries, redraw, opened, store, bulk };
}

const plain = (name: string, over: Partial<Entry> = {}): Entry => ({ ...fakeEntry({ id: `Movie/${name}`, name }), type: "Movie", ...over });
const fav = (name: string): Entry => plain(name, { favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z" });
const series = (): Entry => plain("Dark", { id: "Series/Dark", type: "Series" });
const rowTitles = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-list__row-title"), (el) => el.textContent ?? "");

beforeEach(stubLayout);

afterEach(() => {
    for (const tab of tabs.splice(0)) tab.destroy();
    for (const host of hosts.splice(0)) host.remove();
    unstubLayout();
});

describe("ListTab missing data", () => {
    const icons = { fillable: (n: number) => `fillable ${n}`, elsewhere: (n: number) => `elsewhere ${n}` };
    function gapsOf(initial: { fillable: number; elsewhere: number }) {
        const source = new Source(initial);
        const open = vi.fn();
        const gaps: ListGaps = { counts: () => source.value, onChange: (cb) => source.onChange(cb), open, texts: icons };
        return { source, open, gaps };
    }
    const shown = (host: HTMLElement): string[] =>
        Array.from(host.querySelectorAll<HTMLElement>(".hoard-list__count-slot .hoard-missing-icons__btn"))
            .filter((b) => !b.hidden)
            .map((b) => b.getAttribute("aria-label") ?? "");

    it("shows the icons in the cards view, before the gear, and follows the owner's changes", () => {
        const { gaps, source, open } = gapsOf({ fillable: 2, elsewhere: 0 });
        const { host } = mountTab([plain("Heat")], { gaps });
        expect(shown(host)).toEqual(["fillable 2"]);
        const slot = host.querySelector(".hoard-list__count-slot");
        expect(slot?.firstElementChild?.classList.contains("hoard-missing-icons")).toBe(true);
        expect(slot?.querySelector(".hoard-list__customize")).not.toBeNull();
        source.set({ fillable: 0, elsewhere: 3 });
        expect(shown(host)).toEqual(["elsewhere 3"]);
        click(host.querySelector(".hoard-missing-icons__btn:not([hidden])"));
        expect(open).toHaveBeenCalledOnce();
    });

    it("shows the icons in the list view too, and keeps following after a view switch", () => {
        const { gaps, source } = gapsOf({ fillable: 1, elsewhere: 1 });
        const { host } = mountTab([plain("Heat")], { gaps, stored: { layout: FLAT, view: "list" } });
        expect(rowTitles(host)).toEqual(["Heat"]);
        expect(shown(host)).toEqual(["fillable 1", "elsewhere 1"]);
        source.set({ fillable: 4, elsewhere: 0 });
        expect(shown(host)).toEqual(["fillable 4"]);
    });

    it("draws no icons without gaps or with zero counts, and unsubscribes on destroy", () => {
        expect(mountTab([plain("Heat")]).host.querySelector(".hoard-missing-icons")).toBeNull();
        const { gaps, source } = gapsOf({ fillable: 0, elsewhere: 0 });
        const { host, tab } = mountTab([plain("Heat")], { gaps });
        expect(shown(host)).toEqual([]);
        expect(source.count).toBe(1);
        tab.destroy();
        expect(source.count).toBe(0);
    });
});

describe("ListTab", () => {
    const DEFAULT = {};

    it("shows the cards of the entries and the owner's empty state", () => {
        const { host, entries } = mountTab([plain("Heat")]);
        expect(cardTitles(host)).toEqual(["Heat"]);
        entries.set([]);
        expect(host.querySelector(".hoard-list__empty-text")?.textContent).toBe("Nothing");
        expect(host.querySelector(".hoard-list__empty-icon")?.getAttribute("data-icon")).toBe("box");
    });

    it("renders + only when the owner opens something to add", () => {
        const { host, opened } = mountTab([]);
        click(host.querySelector(".hoard-list__add"));
        expect(opened.add).toHaveBeenCalledOnce();
        expect(mountTab([], { noAdd: true }).host.querySelector(".hoard-list__add")).toBeNull();
    });

    it("opens the owner's search help", () => {
        const { host, opened } = mountTab([]);
        click(host.querySelector(".hoard-search__help"));
        expect(opened.help).toHaveBeenCalledOnce();
    });

    it("uses the two-pane toolbar on the phone", () => {
        const { host } = mountTab([plain("Heat")], { phone: true });
        const search = host.querySelector(".hoard-toolbar__search");
        const actions = host.querySelector(".hoard-toolbar__actions");
        expect(host.querySelector(".hoard-toolbar--phone")).not.toBeNull();
        expect(search?.querySelector(".hoard-search")).not.toBeNull();
        expect(actions?.querySelector(".hoard-list__filters")).not.toBeNull();
        expect(actions?.querySelector(".hoard-list__sort")).not.toBeNull();
        expect(actions?.querySelector(".hoard-list__view")).not.toBeNull();
        expect(actions?.hasAttribute("inert")).toBe(true);
        expect(host.querySelector(".hoard-toolbar__trailing .hoard-list__add")).not.toBeNull();
        click(host.querySelector(".hoard-toolbar__toggle"));
        expect(actions?.hasAttribute("inert")).toBe(false);
        expect(search?.hasAttribute("inert")).toBe(true);
    });

    it("keeps the phone toolbar on the actions pane while it redraws", () => {
        const { host } = mountTab([plain("Heat")], { phone: true, stored: { layout: FLAT, preset: filters({ typeExclude: ["Series"] }) } });
        click(host.querySelector(".hoard-toolbar__toggle"));
        click(host.querySelector(".hoard-list__saved-filter"));
        expect(host.querySelector(".hoard-toolbar__actions")?.hasAttribute("inert")).toBe(false);
    });

    it("switches between cards and list from the view menu and keeps the choice", () => {
        const { host, store } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__view"));
        const menu = Menu.lastShown;
        expect(menu?.items.map((i) => [i.title, i.checked])).toEqual([["Cards", true], ["List", false]]);
        menu?.items[1]?.trigger();
        expect(host.querySelector(".hoard-card")).toBeNull();
        expect(rowTitles(host)).toEqual(["Heat"]);
        expect(store.stored()?.view).toBe("list");
        expect(host.querySelector(".hoard-list__view")?.getAttribute("data-icon")).toBe("list");
    });

    it("keeps every shelf in one scroll container that is the grids' host", () => {
        const { host } = mountTab([fav("a"), plain("b")], { stored: DEFAULT });
        const scroller = host.querySelector(".hoard-list__shelves");
        expect(scroller?.classList.contains("hoard-card-grid-host")).toBe(true);
        expect(host.querySelectorAll(".hoard-card-grid-host")).toHaveLength(1);
        expect(scroller?.querySelectorAll(".hoard-shelf__strip").length).toBe(2);
        expect(scroller?.querySelectorAll(".hoard-card-grid").length).toBe(1);
    });

    it("gives the strip cards the grid's card width again when the width changes", () => {
        const observers: Array<() => void> = [];
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(cb: () => void) {
                    observers.push(cb);
                }
                observe = (): undefined => undefined;
                disconnect = (): undefined => undefined;
            },
        );
        const layout = FLAT.map((s) => (s.id === "favorites" ? { ...s, enabled: true } : s));
        const { host } = mountTab([fav("a"), plain("b")], { stored: { layout } });
        const strip = host.querySelector(".hoard-shelf__strip") ?? host;
        const width = (): string => getComputedStyle(strip).getPropertyValue("--hoard-shelf-card-width");
        expect(width()).toBe("166px");
        Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 400 });
        for (const cb of observers) cb();
        expect(width()).toBe("194px");
        for (const cb of observers) cb();
        expect(width()).toBe("194px");
        vi.unstubAllGlobals();
    });

    it("keeps each strip's horizontal scroll position across a redraw", () => {
        const layout = FLAT.map((s) => (s.id === "favorites" ? { ...s, enabled: true } : s));
        const { host, redraw } = mountTab([fav("a"), fav("c"), plain("b")], { stored: { layout } });
        const strip = (): HTMLElement | null => host.querySelector(".hoard-shelf__strip");
        const before = strip();
        if (!before) throw new Error("no strip");
        before.scrollLeft = 120;
        redraw.set(1);
        expect(strip()).not.toBe(before);
        expect(strip()?.scrollLeft).toBe(120);
    });

    it("never stores the search", () => {
        const { tab, store, host } = mountTab([plain("Heat")]);
        tab.searchFor("heat");
        click(host.querySelector(".hoard-list__view"));
        Menu.lastShown?.items[1]?.trigger();
        expect(store.stored()?.view).toBe("list");
        expect(JSON.stringify(store.stored())).not.toContain("heat");
    });
});

describe("ListTab after destroy", () => {
    /** Counts the views built: each one observes its scroller. */
    function countObservers(): { count: number } {
        const seen = { count: 0 };
        const Base = globalThis.ResizeObserver;
        vi.stubGlobal(
            "ResizeObserver",
            class extends Base {
                constructor(cb: ResizeObserverCallback) {
                    super(cb);
                    seen.count++;
                }
            },
        );
        return seen;
    }

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("ignores a search that fires after destroy", () => {
        vi.useFakeTimers();
        const { tab, host } = mountTab([plain("Heat")]);
        const input = host.querySelector<HTMLInputElement>(".hoard-search__input");
        if (!input) throw new Error("no search box");
        input.value = "heat";
        input.dispatchEvent(new Event("input"));
        const seen = countObservers();
        tab.destroy();
        vi.advanceTimersByTime(1000);
        expect(seen.count).toBe(0);
    });

    it("ignores a bulk delete that ends after destroy", async () => {
        const { tab, host, bulk } = mountTab([plain("Heat")]);
        let finish: (r: BulkResult) => void = () => undefined;
        bulk.remove.mockImplementation(() => new Promise<BulkResult>((resolve) => (finish = resolve)));
        click(host.querySelector(".hoard-list__select"));
        click(host.querySelector(".hoard-list__select-all"));
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(bulk.remove).toHaveBeenCalled());
        const seen = countObservers();
        tab.destroy();
        finish({ done: 1, failed: 0, failedIds: [] });
        await vi.waitFor(() => expect(Notice.shown).toContain("Deleted 1 title."));
        await Promise.resolve();
        expect(seen.count).toBe(0);
    });

    it("closes an open sort popover", () => {
        const { tab, host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__sort"));
        expect(document.body.querySelector(".hoard-sort-popover")).not.toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-sort-popover")).toBeNull();
    });

    it("closes an open filter panel", () => {
        const { tab, host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__filters"));
        expect(document.body.querySelector(".hoard-filter-panel")).not.toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-filter-panel")).toBeNull();
    });

    it("closes the filter panel when the sort popover opens", () => {
        const { tab, host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__filters"));
        click(host.querySelector(".hoard-list__sort"));
        expect(document.body.querySelector(".hoard-filter-panel")).toBeNull();
        expect(document.body.querySelector(".hoard-sort-popover")).not.toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-sort-popover")).toBeNull();
    });

    it("closes the sort popover when the filter panel opens", () => {
        const { tab, host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__sort"));
        click(host.querySelector(".hoard-list__filters"));
        expect(document.body.querySelector(".hoard-sort-popover")).toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-filter-panel")).toBeNull();
    });

    it("closes the sort popover when the view menu opens", () => {
        const { host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__sort"));
        click(host.querySelector(".hoard-list__view"));
        expect(document.body.querySelector(".hoard-sort-popover")).toBeNull();
    });

    it("closes the filter panel when the view menu opens", () => {
        const { host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-list__filters"));
        click(host.querySelector(".hoard-list__view"));
        expect(document.body.querySelector(".hoard-filter-panel")).toBeNull();
    });
});

describe("ListTab selection", () => {
    const DEFAULT = {};
    const selectButton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(".hoard-list__select");
    const allButton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(".hoard-list__select-all");
    const cardsOf = (host: HTMLElement, name: string): HTMLElement[] => Array.from(host.querySelectorAll<HTMLElement>(`.hoard-card[data-id="Movie/${name}"]`));
    const selectedCards = (host: HTMLElement, name: string): HTMLElement[] => cardsOf(host, name).filter((c) => c.classList.contains("is-selected"));
    const headerBox = (host: HTMLElement, label: string): HTMLElement | null =>
        host.querySelector(`.hoard-shelf__select[aria-label="Select all in ${label}"]`);
    const statusSelect = (host: HTMLElement) => host.querySelector<HTMLSelectElement>(".hoard-action-bar__status");
    const pick = (select: HTMLSelectElement | null, value: string): void => {
        if (!select) throw new Error("no status select");
        select.value = value;
        select.dispatchEvent(new Event("change"));
    };

    beforeEach(() => {
        Notice.shown.length = 0;
    });

    it("enters the mode with Select, shows All before it and leaves with a red Cancel that clears the selection", () => {
        const { host } = mountTab([plain("Heat"), plain("Ran")]);
        expect(selectButton(host)?.textContent).toBe("Select");
        expect(allButton(host)).toBeNull();
        click(selectButton(host));
        expect(selectButton(host)?.textContent).toBe("Cancel");
        expect(selectButton(host)?.classList.contains("mod-warning")).toBe(true);
        expect(allButton(host)?.textContent).toBe("All");
        expect(allButton(host)?.nextElementSibling).toBe(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        click(selectButton(host));
        expect(selectButton(host)?.textContent).toBe("Select");
        click(selectButton(host));
        expect(selectedCards(host, "Heat")).toEqual([]);
    });

    it("toggles a card instead of opening it", () => {
        const { host, opened } = mountTab([plain("Heat")]);
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        expect(opened.detail).not.toHaveBeenCalled();
        expect(selectedCards(host, "Heat")).toHaveLength(1);
        expect(allButton(host)?.textContent).toBe("None");
        click(cardsOf(host, "Heat")[0]);
        expect(selectedCards(host, "Heat")).toEqual([]);
    });

    it("selects every visible title with All and clears with None", () => {
        const { host, tab } = mountTab([plain("Heat"), plain("Ran"), plain("Alien")]);
        tab.searchFor("Alien");
        click(selectButton(host));
        click(allButton(host));
        tab.searchFor("");
        expect(cardsOf(host, "Alien")[0]?.classList.contains("is-selected")).toBe(true);
        expect(cardsOf(host, "Heat")[0]?.classList.contains("is-selected")).toBe(false);
        click(allButton(host));
        expect(selectedCards(host, "Alien")).toEqual([]);
    });

    it("selects a whole shelf from its header and marks the card in every shelf", () => {
        const { host } = mountTab([fav("a"), fav("b")], { stored: DEFAULT });
        click(selectButton(host));
        click(headerBox(host, "Favorites"));
        expect(cardsOf(host, "a").length).toBeGreaterThan(1);
        expect(selectedCards(host, "a").length).toBe(cardsOf(host, "a").length);
        expect(headerBox(host, "Favorites")?.textContent).toBe("✓");
        expect(headerBox(host, "Movie")?.textContent).toBe("✓");
        click(cardsOf(host, "b")[0]);
        expect(headerBox(host, "Favorites")?.textContent).toBe("–");
        click(headerBox(host, "Favorites"));
        click(headerBox(host, "Favorites"));
        expect(selectedCards(host, "a")).toEqual([]);
    });

    it("shows no select box outside the mode", () => {
        const { host } = mountTab([fav("a")], { stored: DEFAULT });
        expect(host.querySelector(".hoard-shelf__select")).toBeNull();
    });

    it("shows the action bar only while something is selected", () => {
        const { host } = mountTab([plain("Heat")]);
        click(selectButton(host));
        expect(host.querySelector(".hoard-action-bar")).toBeNull();
        click(cardsOf(host, "Heat")[0]);
        expect(host.querySelector(".hoard-action-bar")).not.toBeNull();
    });

    it("asks before deleting, keeps the mode and empties the selection", async () => {
        const { host, bulk } = mountTab([plain("Heat"), plain("Ran")]);
        click(selectButton(host));
        click(allButton(host));
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Deleted 2 titles."]));
        expect(bulk.confirmDelete).toHaveBeenCalledWith(2, 0);
        expect(bulk.remove).toHaveBeenCalledWith(["Movie/Heat", "Movie/Ran"]);
        expect(selectButton(host)?.textContent).toBe("Cancel");
        expect(selectedCards(host, "Heat")).toEqual([]);
        expect(host.querySelector(".hoard-action-bar")).toBeNull();
    });

    const warning = (host: HTMLElement): HTMLElement | null => host.querySelector<HTMLElement>(".hoard-list__hidden-selected");

    it("warns between toolbar and view while the search hides selected titles", () => {
        const { host, tab } = mountTab([plain("Heat"), plain("Ran"), plain("Alien")]);
        click(selectButton(host));
        click(allButton(host));
        expect(warning(host)?.textContent).toBe("");
        expect(warning(host)?.getAttribute("role")).toBe("status");
        expect(warning(host)?.previousElementSibling?.classList.contains("hoard-list__header")).toBe(true);
        expect(warning(host)?.nextElementSibling?.classList.contains("hoard-list__body")).toBe(true);
        tab.searchFor("Alien");
        expect(warning(host)?.textContent).toBe("2 selected titles are hidden by the search or filter.");
        click(cardsOf(host, "Alien")[0]);
        tab.searchFor("Heat");
        expect(warning(host)?.textContent).toBe("1 selected title is hidden by the search or filter.");
        tab.searchFor("");
        expect(warning(host)?.textContent).toBe("");
        tab.searchFor("Alien");
        click(selectButton(host));
        expect(warning(host)?.textContent).toBe("");
    });

    it("warns in the list view when the filter hides selected titles", () => {
        const preset = filters({ typeExclude: ["Series"] });
        const { host } = mountTab([plain("Heat"), series()], { stored: { view: "list", preset } });
        click(selectButton(host));
        click(allButton(host));
        click(host.querySelector(".hoard-list__saved-filter"));
        expect(warning(host)?.textContent).toBe("1 selected title is hidden by the search or filter.");
    });

    it("names the hidden ones in the delete question", async () => {
        const { host, tab, bulk } = mountTab([plain("Heat"), plain("Ran"), plain("Alien")]);
        click(selectButton(host));
        click(allButton(host));
        tab.searchFor("Alien");
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(bulk.confirmDelete).toHaveBeenCalledWith(3, 2));
    });

    it("deletes nothing when the question is declined", async () => {
        const { host, bulk } = mountTab([plain("Heat")], { confirm: false });
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(bulk.confirmDelete).toHaveBeenCalled());
        await Promise.resolve();
        expect(bulk.remove).not.toHaveBeenCalled();
        expect(selectedCards(host, "Heat")).toHaveLength(1);
    });

    it("says how many failed", async () => {
        const { host } = mountTab([plain("Heat"), plain("Ran")], { bulkResult: () => ({ done: 1, failed: 1, failedIds: ["Movie/Ran"] }) });
        click(selectButton(host));
        click(allButton(host));
        click(host.querySelector(".hoard-action-bar__delete"));
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Deleted 1, 1 could not be deleted: Ran. See the developer console for details."]));
    });

    it("sets the status for the selection and keeps it selected", async () => {
        const { host, bulk } = mountTab([plain("Heat"), plain("Ran")], { bulkResult: (ids) => ({ done: ids.length - 1, failed: 1, failedIds: ["Movie/Ran"] }) });
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        click(cardsOf(host, "Ran")[0]);
        pick(statusSelect(host), "Completed");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Set Completed on 1, 1 failed: Ran. See the developer console for details."]));
        expect(bulk.setStatus).toHaveBeenCalledWith(["Movie/Heat", "Movie/Ran"], "Completed");
        expect(selectedCards(host, "Heat")).toHaveLength(1);
        expect(selectedCards(host, "Ran")).toHaveLength(1);
    });

    it("says how many got the status", async () => {
        const { host } = mountTab([plain("Heat")]);
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        pick(statusSelect(host), "Dropped");
        await vi.waitFor(() => expect(Notice.shown).toEqual(["Set Dropped on 1 title."]));
    });


    it("drops selected ids that vanished", () => {
        const { host, entries } = mountTab([plain("Heat"), plain("Ran")]);
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        entries.set([plain("Ran")]);
        expect(host.querySelector(".hoard-action-bar")).toBeNull();
        expect(allButton(host)?.textContent).toBe("All");
    });

    it("toggles a row instead of opening it in the list view", () => {
        const { host, opened } = mountTab([plain("Heat")], { stored: { view: "list" } });
        click(selectButton(host));
        click(host.querySelector(".hoard-row"));
        expect(opened.detail).not.toHaveBeenCalled();
        expect(host.querySelector<HTMLInputElement>(".hoard-row input[type=checkbox]")?.checked).toBe(true);
        expect(host.querySelector(".hoard-action-bar")).not.toBeNull();
    });

    it("keeps Select and the action bar in the phone's actions pane", () => {
        const { host } = mountTab([plain("Heat")], { phone: true });
        const actions = host.querySelector(".hoard-toolbar__actions");
        click(actions?.querySelector(".hoard-list__select"));
        click(cardsOf(host, "Heat")[0]);
        expect(actions?.querySelector(".hoard-list__select-all")).not.toBeNull();
        expect(actions?.querySelector(".hoard-action-bar")).not.toBeNull();
    });
});
