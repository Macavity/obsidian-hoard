import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { WatchlistRead } from "../services/WatchlistReader";
import { type TabSettings, type WatchlistOpeners, WatchlistTab } from "./WatchlistTab";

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
        typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75" },
        statusColors: { "Watching": "#1", "Plan to watch": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
        coloredTypeBadges: true,
        cardSize: 0,
        cardSizePhone: 0,
        cardTextStyle: "inside",
        ...over,
    };
}

const tabs: WatchlistTab[] = [];
const hosts: HTMLElement[] = [];

function mountTab(list: WatchEntry[], opts: { settings?: Partial<TabSettings>; phone?: boolean; refreshOutcome?: RefreshOutcome } = {}) {
    const entries = new Source<WatchEntry[]>(list);
    const read: WatchlistRead = { list: () => entries.value, get: (id) => entries.value.find((e) => e.id === id), onChange: (cb) => entries.onChange(cb) };
    const settings = new Source(tabSettings(opts.settings));
    const opened = { detail: vi.fn(), edit: vi.fn(), add: vi.fn() };
    const openers: WatchlistOpeners = { openDetail: opened.detail, openEdit: opened.edit, openAdd: opened.add };
    const cards = { queueCover: vi.fn(), refresh: vi.fn(() => Promise.resolve(opts.refreshOutcome ?? "found")) };
    const host = document.body.createDiv();
    hosts.push(host);
    const tab = new WatchlistTab(host, read, { get: () => settings.value, onChange: (cb) => settings.onChange(cb) }, openers, () => opts.phone ?? false, cards);
    tabs.push(tab);
    return { tab, host, entries, settings, opened, cards };
}

const entry = (id: string, dateAdded: string): WatchEntry => movie({ id, name: id.slice(id.indexOf("/") + 1), dateAdded });
const titles = (host: HTMLElement): string[] => Array.from(host.querySelectorAll(".hoard-card__title"), (el) => el.textContent ?? "");
const click = (el: Element | null): void => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};
const columns = (host: HTMLElement): string =>
    getComputedStyle(host.querySelector(".hoard-card-grid") ?? host).getPropertyValue("--hoard-card-grid-columns");

// happy-dom does no layout: every element reports a 700 x 1000 box, enough for all test cards
beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 700 });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 1000 });
});

afterEach(() => {
    for (const tab of tabs.splice(0)) tab.destroy();
    for (const host of hosts.splice(0)) host.remove();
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

    it("shows a hint instead of the grid when there is no entry, and keeps + (R7)", () => {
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

    it("opens the edit form from the card menu without opening the detail view (R6)", () => {
        const { host, opened } = mountTab([movie({ id: "Movie/Heat" })]);
        click(host.querySelector(".hoard-card__menu-btn"));
        const items = Array.from(host.querySelectorAll(".hoard-card-menu__item"));
        expect(items.map((el) => el.textContent)).toEqual(["Edit", "Refresh poster", "Refresh rating"]);
        click(items[0] ?? null);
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

    it("redraws in place when the entries change (R11)", () => {
        const { host, entries } = mountTab([movie({ id: "Movie/Heat", status: "Watching" })]);
        const grid = host.querySelector(".hoard-card-grid");
        entries.set([movie({ id: "Movie/Heat", status: "Completed" })]);
        expect(host.querySelector(".hoard-card__status")?.textContent).toBe("Completed");
        expect(host.querySelector(".hoard-card-grid")).toBe(grid);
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

    it("changes the column count when the card size changes, without remounting (settings R15)", () => {
        const { host, settings } = mountTab([movie()]);
        const grid = host.querySelector(".hoard-card-grid");
        expect(columns(host)).toBe("4");
        settings.set(tabSettings({ cardSize: -3 }));
        expect(columns(host)).toBe("6");
        expect(host.querySelector(".hoard-card-grid")).toBe(grid);
    });

    it("stops listening and clears its host on destroy", () => {
        const { tab, host, entries, settings } = mountTab([movie()]);
        tab.destroy();
        expect(entries.count).toBe(0);
        expect(settings.count).toBe(0);
        expect(host.childElementCount).toBe(0);
    });
});
