import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import type { ShelfCustomizeOptions } from "../../../design-system/ShelfCustomizeModal";
import { movie, series } from "../domain/entryFakes";
import { NO_FILTERS, type ListFilters } from "../../../shared/listing/listFilter";
import type { EntryCredits } from "../domain/listSearch";
import type { WatchEntry, WatchStatus } from "../domain/model";
import type { BulkResult } from "../services/bulkActions";
import { ListStateStore } from "../../../shared/listing/ListStateStore";
import { WATCH_LIST_STATE } from "../domain/listState";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { TabSettings, WatchlistOpeners } from "./tabTypes";
import { WatchlistTab } from "./WatchlistTab";

/** A changeable source with the onChange contract of the reader and the settings service. */
class Source<T> {
    private readonly listeners = new Set<() => void>();
    constructor(public value: T) {}
    set(value: T): void {
        this.value = value;
        for (const cb of this.listeners) cb();
    }
    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
    get count(): number {
        return this.listeners.size;
    }
}

function tabSettings(over: Partial<TabSettings> = {}): TabSettings {
    return {
        typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75", Comics: "#7F77DD" },
        statusColors: { "Watching": "#1", "Plan to watch": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
        coloredTypeBadges: true,
        cardSize: 0,
        cardSizePhone: 0,
        cardTextStyle: "inside",
        priorities: [{ name: "High", color: "#f00" }, { name: "Low", color: "#0f0" }],
        ratingTiers: [1, 2, 3, 4, 5].map((n) => ({ label: `T${n}`, color: `#00${n}` })),
        dateFormat: "iso",
        ...over,
    };
}

/** A device store in memory; `stored()` is what the list state wrote. */
function memStore(list?: unknown) {
    const data = new Map<string, unknown>(list === undefined ? [] : [["list", list]]);
    return {
        get: <T>(key: string, read: (v: unknown) => T | undefined): T | undefined => (data.has(key) ? read(data.get(key)) : undefined),
        set: vi.fn((key: string, v: unknown) => Promise.resolve(void data.set(key, structuredClone(v)))),
        stored: () => data.get("list") as Record<string, unknown> | undefined,
    };
}

/** Every shelf off: one flat grid. */
const FLAT = ["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", "byType", "byStatus", "byCategory"].map((id) => ({ id, enabled: false }));
const filters = (over: Partial<ListFilters>): ListFilters => ({ ...structuredClone(NO_FILTERS), ...over });

const tabs: WatchlistTab[] = [];
const hosts: HTMLElement[] = [];

interface MountOptions {
    settings?: Partial<TabSettings>;
    phone?: boolean;
    refreshOutcome?: RefreshOutcome;
    /** The stored list state; default: the flat grid. */
    stored?: unknown;
    credits?: (e: WatchEntry) => EntryCredits;
    /** The answer to the delete question; default yes. */
    confirm?: boolean;
    /** What a bulk action reports; default: all done. */
    bulkResult?: (ids: readonly string[]) => BulkResult;
}

function mountTab(list: WatchEntry[], opts: MountOptions = {}) {
    const entries = new Source<WatchEntry[]>(list);
    const read: WatchlistRead = { list: () => entries.value, get: (id) => entries.value.find((e) => e.id === id), onChange: (cb) => entries.onChange(cb) };
    const settings = new Source(tabSettings(opts.settings));
    const creditsChanged = new Source(0);
    const opened = { favorite: vi.fn(), detail: vi.fn(), edit: vi.fn(), add: vi.fn(), help: vi.fn(), shelves: vi.fn((_o: ShelfCustomizeOptions) => undefined) };
    const openers: WatchlistOpeners = {
        openDetail: opened.detail,
        toggleFavorite: opened.favorite,
        openEdit: opened.edit,
        openAdd: opened.add,
        openSearchHelp: opened.help,
        openShelfCustomize: opened.shelves,
    };
    const cards = { queueCover: vi.fn(), refresh: vi.fn(() => Promise.resolve(opts.refreshOutcome ?? "found")) };
    const store = memStore(opts.stored ?? { layout: FLAT });
    const host = document.body.createDiv();
    hosts.push(host);
    const credits = { of: opts.credits ?? (() => ({ director: [], cast: [], studio: [] })), onChange: (cb: () => void) => creditsChanged.onChange(cb) };
    const settingsRead = { get: () => settings.value, onChange: (cb: () => void) => settings.onChange(cb) };
    const result = opts.bulkResult ?? ((ids: readonly string[]) => ({ done: ids.length, failed: 0, failedIds: [] }));
    const bulk = {
        confirmDelete: vi.fn((_count: number, _hidden: number) => Promise.resolve(opts.confirm ?? true)),
        remove: vi.fn((ids: readonly string[]) => Promise.resolve(result(ids))),
        setStatus: vi.fn((ids: readonly string[], _status: WatchStatus) => Promise.resolve(result(ids))),
    };
    const tab = new WatchlistTab(host, read, settingsRead, openers, () => opts.phone ?? false, cards, new ListStateStore(store, WATCH_LIST_STATE), credits, bulk);
    tabs.push(tab);
    return { tab, host, entries, settings, opened, cards, store, creditsChanged, bulk };
}

const entry = (id: string, dateAdded: string): WatchEntry => movie({ id, name: id.slice(id.indexOf("/") + 1), dateAdded });
const plain = (name: string, over: Partial<WatchEntry> = {}): WatchEntry => movie({ id: `Movie/${name}`, name, ...over });
const fav = (name: string): WatchEntry => plain(name, { favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z" });
const titles = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-card__title"), (el) => el.textContent ?? "");
const headers = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll(".hoard-shelf__header, .hoard-watchlist__group-title"), (el) => el.textContent ?? "");
const countLine = (host: HTMLElement): string => host.querySelector(".hoard-watchlist__count-text")?.textContent ?? "";
const rowTitles = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-watchlist__row-title"), (el) => el.textContent ?? "");
const click = (el: Element | null | undefined): void => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};
const columns = (host: HTMLElement): string =>
    getComputedStyle(host.querySelector(".hoard-card-grid") ?? host).getPropertyValue("--hoard-card-grid-columns");
const panelRow = (text: string): HTMLInputElement | null =>
    Array.from(document.body.querySelectorAll<HTMLElement>(".hoard-filter-panel__row"))
        .find((row) => row.textContent === text)
        ?.querySelector("input") ?? null;
const untick = (text: string): void => {
    const box = panelRow(text);
    if (!box) throw new Error(`no filter row ${text}`);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
};

// happy-dom does no layout: every element reports a 700 x 1000 box, enough for all test cards
beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 700 });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 1000 });
});

afterEach(() => {
    for (const tab of tabs.splice(0)) tab.destroy();
    for (const host of hosts.splice(0)) host.remove();
    for (const panel of Array.from(document.body.querySelectorAll(".hoard-filter-panel, .hoard-sort-popover"))) panel.remove();
    Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
});

describe("WatchlistTab", () => {
    it("shows newest first, undated last, ties by title (R2)", () => {
        const { host } = mountTab([
            entry("Series/B", ""),
            entry("Series/A", ""),
            entry("Movie/Old", "2024-01-01T00:00:00Z"),
            entry("Movie/New", "2026-01-01T00:00:00Z"),
        ]);
        expect(titles(host)).toEqual(["New", "Old", "A", "B"]);
    });

    it("shows a hint instead of the lone flat grid when there is no entry, and keeps + (R7)", () => {
        const { host, opened } = mountTab([]);
        expect(host.querySelector(".hoard-watchlist__empty-text")?.textContent).toBe("No titles match your filters");
        expect(host.querySelectorAll(".hoard-card")).toHaveLength(0);
        click(host.querySelector(".hoard-watchlist__add"));
        expect(opened.add).toHaveBeenCalledOnce();
    });

    it("draws the film icon in the empty state (watchlist-tab R7)", () => {
        const { host } = mountTab([]);
        expect(host.querySelector(".hoard-watchlist__empty-icon")?.getAttribute("data-icon")).toBe("film");
    });

    it("drops the hint once entries arrive, and shows it again when they are gone", () => {
        const { host, entries } = mountTab([]);
        entries.set([movie()]);
        expect(host.querySelector(".hoard-watchlist__empty")).toBeNull();
        expect(titles(host)).toEqual(["Heat"]);
        entries.set([]);
        expect(host.querySelectorAll(".hoard-watchlist__empty")).toHaveLength(1);
    });

    it("labels + on the desktop and keeps it an icon with an accessible name on the phone (R8, R12)", () => {
        const desktop = mountTab([]).host.querySelector(".hoard-watchlist__add");
        expect(desktop?.textContent).toBe("Add title");
        const phone = mountTab([], { phone: true }).host.querySelector(".hoard-watchlist__add");
        expect(phone?.textContent).toBe("");
        expect(phone?.getAttribute("aria-label")).toBe("Add title");
        expect(phone?.getAttribute("data-icon")).toBe("plus");
    });

    it("opens the detail view on a card click (R6)", () => {
        const { host, opened } = mountTab([movie({ id: "Movie/Heat" })]);
        click(host.querySelector(".hoard-card"));
        expect(opened.detail).toHaveBeenCalledWith("Movie/Heat");
    });

    it("marks a favourite card and offers the toggle in its menu", () => {
        const { host, opened } = mountTab([fav("Heat"), plain("Ran")]);
        const cardOf = (name: string): HTMLElement => Array.from(host.querySelectorAll<HTMLElement>(".hoard-card")).find((c) => c.querySelector(".hoard-card__title")?.textContent === name) as HTMLElement;
        expect(cardOf("Heat").querySelector(".hoard-card__corner")?.getAttribute("aria-label")).toBe("Favorite");
        expect(cardOf("Ran").querySelector(".hoard-card__corner")).toBeNull();
        const items = (name: string): HTMLElement[] => {
            click(cardOf(name).querySelector(".hoard-card__menu-btn"));
            return Array.from(host.querySelectorAll<HTMLElement>(".hoard-card-menu__item"));
        };
        const heat = items("Heat");
        expect(heat.map((el) => el.textContent)).toContain("Remove from favorites");
        click(heat.find((el) => el.textContent === "Remove from favorites"));
        expect(opened.favorite).toHaveBeenCalledWith("Movie/Heat");
    });

    it("opens the edit form from the card menu without opening the detail view (R6)", () => {
        const { host, opened } = mountTab([movie({ id: "Movie/Heat" })]);
        click(host.querySelector(".hoard-card__menu-btn"));
        const items = Array.from(host.querySelectorAll(".hoard-card-menu__item"));
        expect(items.map((el) => el.textContent)).toEqual(["Edit", "Add to favorites", "Refresh poster", "Refresh rating"]);
        click(items[0]);
        expect(opened.edit).toHaveBeenCalledWith("Movie/Heat");
        expect(opened.detail).not.toHaveBeenCalled();
    });

    it("refreshes the poster and the rating from the card menu, with a notice", async () => {
        const { host, cards, opened } = mountTab([movie({ id: "Movie/Heat", cover: "https://img.example/p.jpg" })], { refreshOutcome: "notfound" });
        const item = (label: string): Element | null =>
            Array.from(host.querySelectorAll(".hoard-card-menu__item")).find((el) => el.textContent === label) ?? null;
        click(host.querySelector(".hoard-card__menu-btn"));
        click(item("Refresh poster"));
        click(host.querySelector(".hoard-card__menu-btn"));
        click(item("Refresh rating"));
        expect(cards.refresh.mock.calls).toEqual([["Movie/Heat", "poster"], ["Movie/Heat", "rating"]]);
        await vi.waitFor(() => expect(Notice.shown).toEqual(["No poster found for this title.", "No community rating found for this title."]));
        expect(opened.detail).not.toHaveBeenCalled();
        Notice.shown.length = 0;
    });

    it("asks for the cover of a card without one as it is built", () => {
        const { cards } = mountTab([movie({ id: "Movie/Heat" }), movie({ id: "Movie/Ran", cover: "https://img.example/r.jpg" })]);
        expect(cards.queueCover.mock.calls).toEqual([["Movie/Heat"]]);
    });

    it("redraws in the same scroll container when the entries change (R11)", () => {
        const { host, entries } = mountTab([movie({ id: "Movie/Heat", status: "Watching" })]);
        const scroller = host.querySelector(".hoard-watchlist__shelves");
        entries.set([movie({ id: "Movie/Heat", status: "Completed" })]);
        expect(host.querySelector(".hoard-card__status")?.textContent).toBe("Completed");
        expect(host.querySelector(".hoard-watchlist__shelves")).toBe(scroller);
    });

    it("redraws when a setting changes (R10, R11)", () => {
        const { host, settings } = mountTab([series()]);
        expect(host.querySelector(".hoard-badge--colored")).not.toBeNull();
        expect(host.querySelector(".hoard-card__cell")).toBeNull();
        settings.set(tabSettings({ coloredTypeBadges: false, cardTextStyle: "under" }));
        expect(host.querySelector(".hoard-badge--colored")).toBeNull();
        expect(host.querySelector(".hoard-card__cell .hoard-card__info")).not.toBeNull();
    });

    it("takes the desktop card size on desktop and tablet, the phone card size on the phone (R10, R12)", () => {
        expect(columns(mountTab([movie()], { settings: { cardSize: 0, cardSizePhone: -3 } }).host)).toBe("4");
        expect(columns(mountTab([movie()], { settings: { cardSize: 0, cardSizePhone: -3 }, phone: true }).host)).toBe("6");
    });

    it("changes the column count when the card size changes (settings R15)", () => {
        const { host, settings } = mountTab([movie()]);
        expect(columns(host)).toBe("4");
        settings.set(tabSettings({ cardSize: -3 }));
        expect(columns(host)).toBe("6");
    });

    it("stops listening and clears its host on destroy", () => {
        const { tab, host, entries, settings, creditsChanged } = mountTab([movie()]);
        tab.destroy();
        expect(entries.count).toBe(0);
        expect(settings.count).toBe(0);
        expect(creditsChanged.count).toBe(0);
        expect(host.childElementCount).toBe(0);
    });
});

describe("WatchlistTab after destroy", () => {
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
        click(host.querySelector(".hoard-watchlist__select"));
        click(host.querySelector(".hoard-watchlist__select-all"));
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
        click(host.querySelector(".hoard-watchlist__sort"));
        expect(document.body.querySelector(".hoard-sort-popover")).not.toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-sort-popover")).toBeNull();
    });

    it("closes an open filter panel", () => {
        const { tab, host } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-watchlist__filters"));
        expect(document.body.querySelector(".hoard-filter-panel")).not.toBeNull();
        tab.destroy();
        expect(document.body.querySelector(".hoard-filter-panel")).toBeNull();
    });
});

describe("WatchlistTab shelves", () => {
    const DEFAULT = {};

    it("shows the shelves in layout order with counts", () => {
        const { host } = mountTab([fav("a"), plain("b")], { stored: DEFAULT });
        expect(headers(host)).toEqual(["Favorites (1)", "Recently added (2)", "Recently watched (0)", "Recently released (0)", "By type", "Movie (2)"]);
        expect(countLine(host)).toBe("2 titles");
    });

    it("keeps every shelf in one scroll container that is the grids' host", () => {
        const { host } = mountTab([fav("a"), plain("b")], { stored: DEFAULT });
        const scroller = host.querySelector(".hoard-watchlist__shelves");
        expect(scroller?.classList.contains("hoard-card-grid-host")).toBe(true);
        expect(host.querySelectorAll(".hoard-card-grid-host")).toHaveLength(1);
        expect(scroller?.querySelectorAll(".hoard-shelf__strip").length).toBe(2);
        expect(scroller?.querySelectorAll(".hoard-card-grid").length).toBe(1);
    });

    it("shows an empty shelf with its hint while nothing narrows the view", () => {
        const { host } = mountTab([plain("b")], { stored: DEFAULT });
        expect(host.querySelector(".hoard-shelf__empty")?.textContent).toBe("No favorites yet; mark a title as favorite to see it here.");
    });

    it("narrows cards and list to the search and drops empty shelves", () => {
        const { host, tab } = mountTab([fav("Heat"), plain("Alien")], { stored: DEFAULT });
        tab.searchFor("alien");
        expect(headers(host)).not.toContain("Favorites (1)");
        expect(headers(host)).toEqual(["Recently added (1)", "By type", "Movie (1)"]);
        expect(countLine(host)).toBe("1 title");
        expect(host.querySelector<HTMLInputElement>(".hoard-search__input")?.value).toBe("alien");
    });

    it("shows the flat grid with a header only next to another shelf", () => {
        const layout = FLAT.map((s) => (s.id === "favorites" ? { ...s, enabled: true } : s));
        const { host } = mountTab([fav("a"), plain("b")], { stored: { layout } });
        expect(headers(host)).toEqual(["Favorites (1)", "All titles (2)"]);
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
        const { host, settings } = mountTab([fav("a"), fav("c"), plain("b")], { stored: { layout } });
        const strip = (): HTMLElement | null => host.querySelector(".hoard-shelf__strip");
        const before = strip();
        if (!before) throw new Error("no strip");
        before.scrollLeft = 120;
        settings.set(tabSettings({ cardTextStyle: "under" }));
        expect(strip()).not.toBe(before);
        expect(strip()?.scrollLeft).toBe(120);
    });

    it("says no title matches when search leaves nothing", () => {
        const { host, tab } = mountTab([fav("Heat")], { stored: DEFAULT });
        tab.searchFor("zzzzzz");
        expect(headers(host)).toEqual([]);
        expect(host.querySelector(".hoard-watchlist__empty-text")?.textContent).toBe("No titles match your filters");
        expect(countLine(host)).toBe("0 titles");
    });

    it("searches the credits and searches again when they change", () => {
        let cast = ["Al Pacino"];
        const { host, tab, creditsChanged } = mountTab([plain("Heat"), plain("Ran")], { credits: (e) => ({ director: [], studio: [], cast: e.name === "Heat" ? cast : [] }) });
        tab.searchFor('cast:"Al Pacino"');
        expect(titles(host)).toEqual(["Heat"]);
        cast = [];
        creditsChanged.set(1);
        expect(titles(host)).toEqual([]);
    });

    it("customizes the rows behind the open dialog and keeps the layout", () => {
        const { host, opened, store } = mountTab([fav("a")], { stored: DEFAULT });
        click(host.querySelector(".hoard-watchlist__customize"));
        const opts = opened.shelves.mock.calls[0]?.[0];
        expect(opts?.rows().map((r) => r.label)).toEqual(["Favorites", "Recently added", "Recently watched", "Recently released", "By type", "By status", "By category"]);
        opts?.onToggle("favorites", false);
        expect(headers(host)[0]).toBe("Recently added (1)");
        opts?.onMove("byType", -1);
        expect(opts?.rows()[3]?.id).toBe("byType");
        expect(store.stored()?.layout).toEqual(opts?.rows().map((r) => ({ id: r.id, enabled: r.enabled })));
    });

    it("never stores the search", () => {
        const { tab, store, host } = mountTab([plain("Heat")]);
        tab.searchFor("heat");
        click(host.querySelector(".hoard-watchlist__view"));
        Menu.lastShown?.items[1]?.trigger();
        expect(store.stored()?.view).toBe("list");
        expect(JSON.stringify(store.stored())).not.toContain("heat");
    });
});

describe("WatchlistTab toolbar", () => {
    it("opens the search help with the searched fields", () => {
        const { host, opened } = mountTab([]);
        click(host.querySelector(".hoard-search__help"));
        const [texts, fields] = opened.help.mock.calls[0] as [{ title: string; examples: string[] }, { name: string; text: boolean; number: boolean }[]];
        expect(texts.title).toBe("Search tips");
        expect(texts.examples).toHaveLength(7);
        expect(fields.map((f) => f.name)).toEqual(["title", "director", "studio", "cast", "year", "rating"]);
        expect(fields.find((f) => f.name === "rating")).toEqual({ name: "rating", text: false, number: true });
    });

    it("restores view, filters and sort from the device state", () => {
        const stored = { view: "list", filters: filters({ statusExclude: ["Dropped"] }) };
        const { host } = mountTab([plain("x", { status: "Dropped" }), plain("y")], { stored });
        expect(rowTitles(host)).toEqual(["y"]);
        expect(host.querySelector(".hoard-watchlist__filter-dot")).not.toBeNull();
    });

    it("applies the filter panel only on Apply and keeps it for the next start", () => {
        const { host, store } = mountTab([plain("Heat"), series()]);
        click(host.querySelector(".hoard-watchlist__filters"));
        untick("Series");
        // nothing applies before Apply
        expect(titles(host)).toHaveLength(2);
        click(document.body.querySelector(".hoard-filter-panel__apply"));
        expect(titles(host)).toEqual(["Heat"]);
        expect(store.stored()?.filters).toMatchObject({ typeExclude: ["Series"] });
        expect(host.querySelector(".hoard-watchlist__filter-dot")).not.toBeNull();
        click(host.querySelector(".hoard-watchlist__clear-filters"));
        expect(titles(host)).toHaveLength(2);
        expect(host.querySelector(".hoard-watchlist__clear-filters")).toBeNull();
        expect(store.stored()?.filters).toMatchObject({ typeExclude: [] });
    });

    it("offers priorities, categories and the exclusive options in the filter panel", () => {
        const { host } = mountTab([plain("Heat", { category: ["Noir"], rating: 3.5 })]);
        click(host.querySelector(".hoard-watchlist__filters"));
        const rows = Array.from(document.body.querySelectorAll(".hoard-filter-panel__row"), (r) => r.textContent);
        expect(rows).toEqual(expect.arrayContaining(["✦ Recently arrived", "Empty", "3½★", "High", "Low", "No priority", "Noir", "No category"]));
    });

    it("highlights the saved filter only while the filters equal it", () => {
        const preset = filters({ typeExclude: ["Series"] });
        const { host, store } = mountTab([plain("Heat"), series()], { stored: { layout: FLAT, preset } });
        const saved = (): HTMLElement | null => host.querySelector(".hoard-watchlist__saved-filter");
        expect(saved()?.classList.contains("is-active")).toBe(false);
        click(saved());
        expect(saved()?.classList.contains("is-active")).toBe(true);
        expect(titles(host)).toEqual(["Heat"]);
        expect(store.stored()?.filters).toMatchObject({ typeExclude: ["Series"] });
        click(host.querySelector(".hoard-watchlist__filters"));
        untick("Movie");
        click(document.body.querySelector(".hoard-filter-panel__apply"));
        expect(saved()?.classList.contains("is-active")).toBe(false);
    });

    it("shows the saved filter only with a preset, and saves and deletes it from the panel", () => {
        const { host, store } = mountTab([plain("Heat"), series()]);
        expect(host.querySelector(".hoard-watchlist__saved-filter")).toBeNull();
        click(host.querySelector(".hoard-watchlist__filters"));
        untick("Series");
        click(Array.from(document.body.querySelectorAll(".hoard-filter-panel__top button")).find((b) => b.textContent === "Save"));
        expect(store.stored()?.preset).toMatchObject({ typeExclude: ["Series"] });
        expect(titles(host)).toHaveLength(2);
        expect(host.querySelector(".hoard-watchlist__saved-filter")).not.toBeNull();
        click(host.querySelector(".hoard-watchlist__filters"));
        click(Array.from(document.body.querySelectorAll(".hoard-filter-panel__top button")).find((b) => b.textContent === "Delete"));
        expect(store.stored()?.preset).toBeNull();
        expect(host.querySelector(".hoard-watchlist__saved-filter")).toBeNull();
    });

    it("sorts from the popover and keeps the choice", () => {
        const { host, store } = mountTab([plain("Zulu", { dateAdded: "2026-01-02" }), plain("Alpha", { dateAdded: "2026-01-01" })]);
        expect(titles(host)).toEqual(["Zulu", "Alpha"]);
        click(host.querySelector(".hoard-watchlist__sort"));
        const select = document.body.querySelector<HTMLSelectElement>(".hoard-sort-popover__select");
        if (!select) throw new Error("no sort popover");
        select.value = "title";
        select.dispatchEvent(new Event("change"));
        expect(titles(host)).toEqual(["Alpha", "Zulu"]);
        expect(store.stored()?.sort).toMatchObject({ key: "title", dir: "asc" });
        const options = Array.from(select.options, (o) => o.textContent);
        expect(options).toContain("Date watched");
    });

    it("switches between cards and list from the view menu and keeps the choice", () => {
        const { host, store } = mountTab([plain("Heat")]);
        click(host.querySelector(".hoard-watchlist__view"));
        const menu = Menu.lastShown;
        expect(menu?.items.map((i) => [i.title, i.checked])).toEqual([["Cards", true], ["List", false]]);
        menu?.items[1]?.trigger();
        expect(host.querySelector(".hoard-card")).toBeNull();
        expect(rowTitles(host)).toEqual(["Heat"]);
        expect(store.stored()?.view).toBe("list");
        expect(host.querySelector(".hoard-watchlist__view")?.getAttribute("data-icon")).toBe("list");
    });

    it("uses the two-pane toolbar on the phone", () => {
        const { host } = mountTab([plain("Heat")], { phone: true });
        const search = host.querySelector(".hoard-toolbar__search");
        const actions = host.querySelector(".hoard-toolbar__actions");
        expect(host.querySelector(".hoard-toolbar--phone")).not.toBeNull();
        expect(search?.querySelector(".hoard-search")).not.toBeNull();
        expect(actions?.querySelector(".hoard-watchlist__filters")).not.toBeNull();
        expect(actions?.querySelector(".hoard-watchlist__sort")).not.toBeNull();
        expect(actions?.querySelector(".hoard-watchlist__view")).not.toBeNull();
        expect(actions?.hasAttribute("inert")).toBe(true);
        expect(host.querySelector(".hoard-toolbar__trailing .hoard-watchlist__add")).not.toBeNull();
        click(host.querySelector(".hoard-toolbar__toggle"));
        expect(actions?.hasAttribute("inert")).toBe(false);
        expect(search?.hasAttribute("inert")).toBe(true);
    });

    it("keeps the phone toolbar on the actions pane while it redraws", () => {
        const { host } = mountTab([plain("Heat")], { phone: true, stored: { layout: FLAT, preset: filters({ typeExclude: ["Series"] }) } });
        click(host.querySelector(".hoard-toolbar__toggle"));
        click(host.querySelector(".hoard-watchlist__saved-filter"));
        expect(host.querySelector(".hoard-toolbar__actions")?.hasAttribute("inert")).toBe(false);
    });
});

describe("WatchlistTab list view", () => {
    const LIST = { view: "list" };

    it("shows the columns and one row per visible title, sorted", () => {
        const heat = plain("Heat", { dateAdded: "2026-01-02", priority: "High", rating: 4, dateStarted: "2026-01-05", status: "Watching", releaseDate: "1995-12-15" });
        const { host } = mountTab([plain("Ran", { dateAdded: "2026-01-01" }), heat], { stored: LIST });
        expect(Array.from(host.querySelectorAll(".hoard-row-table__head-cell"), (c) => c.textContent)).toEqual(["Title", "Priority", "Started", "Rating", "Status"]);
        expect(rowTitles(host)).toEqual(["Heat", "Ran"]);
        const first = host.querySelector(".hoard-row");
        expect(first?.querySelector(".hoard-row-table__cell--priority")?.textContent).toBe("High");
        expect(first?.querySelector(".hoard-row-table__cell--started")?.textContent).toBe("2026-01-05");
        expect(first?.querySelector(".hoard-row-table__cell--rating")?.textContent).toBe("★ 4/5");
        expect(first?.querySelector(".hoard-row-table__cell--status")?.textContent).toBe("Watching");
        expect(first?.querySelector(".hoard-watchlist__row-year")?.textContent).toBe("1995");
        const second = host.querySelectorAll(".hoard-row")[1];
        expect(second?.querySelector(".hoard-row-table__cell--started")?.textContent).toBe("—");
        expect(second?.querySelector(".hoard-row-table__cell--rating")?.textContent).toBe("—");
        expect(countLine(host)).toBe("2 titles");
    });

    it("opens the detail view on a row click", () => {
        const { host, opened } = mountTab([plain("Heat")], { stored: LIST });
        click(host.querySelector(".hoard-row"));
        expect(opened.detail).toHaveBeenCalledWith("Movie/Heat");
    });

    it("says no title matches when the list is empty", () => {
        const { host, tab } = mountTab([plain("Heat")], { stored: LIST });
        tab.searchFor("zzzzzz");
        expect(host.querySelector(".hoard-row-table__empty")?.textContent).toBe("No titles match your filters.");
    });

    it("shows only title and status on the phone", () => {
        const { host } = mountTab([plain("Heat")], { stored: LIST, phone: true });
        expect(Array.from(host.querySelectorAll(".hoard-row-table__head-cell"), (c) => c.textContent)).toEqual(["Title", "Status"]);
    });
});

describe("WatchlistTab selection", () => {
    const DEFAULT = {};
    const selectButton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(".hoard-watchlist__select");
    const allButton = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(".hoard-watchlist__select-all");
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

    const warning = (host: HTMLElement): HTMLElement | null => host.querySelector<HTMLElement>(".hoard-watchlist__hidden-selected");

    it("warns between toolbar and view while the search hides selected titles", () => {
        const { host, tab } = mountTab([plain("Heat"), plain("Ran"), plain("Alien")]);
        click(selectButton(host));
        click(allButton(host));
        expect(warning(host)?.textContent).toBe("");
        expect(warning(host)?.getAttribute("role")).toBe("status");
        expect(warning(host)?.previousElementSibling?.classList.contains("hoard-watchlist__header")).toBe(true);
        expect(warning(host)?.nextElementSibling?.classList.contains("hoard-watchlist__body")).toBe(true);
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
        click(host.querySelector(".hoard-watchlist__saved-filter"));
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

    it("offers every status but To be released", () => {
        const { host } = mountTab([plain("Heat")]);
        click(selectButton(host));
        click(cardsOf(host, "Heat")[0]);
        const options = Array.from(statusSelect(host)?.options ?? [], (o) => o.value);
        expect(options).toEqual(["", "Watching", "Plan to watch", "Completed", "Dropped"]);
        expect(statusSelect(host)?.options[0]?.textContent).toBe("Status…");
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
        click(actions?.querySelector(".hoard-watchlist__select"));
        click(cardsOf(host, "Heat")[0]);
        expect(actions?.querySelector(".hoard-watchlist__select-all")).not.toBeNull();
        expect(actions?.querySelector(".hoard-action-bar")).not.toBeNull();
    });
});
