import type { App } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { setLanguage } from "../../../shared/i18n";
import type { CollectionPart } from "../domain/collectionMatch";
import { movie } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { CardSettings } from "./cardModel";
import type { PartsAdded } from "./collectionAdd";
import { CollectionModal } from "./CollectionModal";

const SETTINGS: CardSettings = {
    typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75", Comics: "#7F77DD", Books: "#b" },
    statusColors: { "Watching": "#1", "Plan to watch": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
    coloredTypeBadges: true,
};

const MATRIX: TmdbCollection = {
    id: 2344,
    name: "The Matrix Collection",
    overview: "Four films about a simulated world.",
    posterUrl: "https://img/collection.jpg",
    parts: [
        { tmdbId: 605, title: "The Matrix Revolutions", releaseDate: "2003-11-05", posterUrl: "" },
        { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
        { tmdbId: 624860, title: "The Matrix Resurrections", releaseDate: "", posterUrl: "" },
        { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "https://img/604.jpg" },
    ],
};

class Store implements WatchlistRead {
    readonly map = new Map<string, WatchEntry>();
    private readonly listeners = new Set<() => void>();
    list(): readonly WatchEntry[] {
        return [...this.map.values()];
    }
    get(id: string): WatchEntry | undefined {
        return this.map.get(id);
    }
    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
    emit(): void {
        for (const cb of this.listeners) cb();
    }
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const modals: CollectionModal[] = [];

type Adder = (parts: readonly CollectionPart[], onProgress: (current: number, total: number) => void) => Promise<PartsAdded>;

function open(opts: { phone?: boolean; add?: Adder } = {}) {
    const store = new Store();
    store.map.set("Movie/The Matrix", movie({ id: "Movie/The Matrix", name: "The Matrix", tmdbId: 603, status: "Completed" }));
    const openDetail = vi.fn();
    const addParts = vi.fn<Adder>(opts.add ?? (() => Promise.resolve({ added: 0, failed: 0 })));
    const modal = new CollectionModal({} as App, MATRIX, store, { get: () => SETTINGS }, openDetail, addParts, opts.phone ?? false);
    modals.push(modal);
    modal.open();
    const el = modal.contentEl;
    const cells = (): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>(".hoard-collection__grid > .hoard-card__cell"));
    const cell = (title: string): HTMLElement => {
        const found = cells().find((c) => c.querySelector(".hoard-card__title")?.textContent === title);
        if (!found) throw new Error(`no card ${title}`);
        return found;
    };
    const button = (sel: string): HTMLButtonElement => {
        const found = el.querySelector<HTMLButtonElement>(sel);
        if (!found) throw new Error(`no ${sel}`);
        return found;
    };
    return { modal, store, el, openDetail, addParts, cells, cell, button };
}

beforeEach(() => {
    setLanguage("en");
    Notice.shown.length = 0;
});

afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    vi.restoreAllMocks();
});

describe("CollectionModal", () => {
    it("shows poster, name, how many are owned and the overview", () => {
        const { el } = open();
        expect(el.querySelector<HTMLImageElement>(".hoard-collection__cover img")?.getAttribute("src")).toBe("https://img/collection.jpg");
        expect(el.querySelector(".hoard-collection__name")?.textContent).toBe("The Matrix Collection");
        expect(el.querySelector(".hoard-collection__meta")?.textContent).toBe("1 of 4 in your library");
        expect(el.querySelector(".hoard-collection__overview")?.textContent).toBe("Four films about a simulated world.");
    });

    it("hides the collection poster when it fails to load", () => {
        const { el } = open();
        el.querySelector("img.hoard-collection__cover-image")?.dispatchEvent(new Event("error"));
        expect(el.querySelector(".hoard-collection__cover")).toBeNull();
    });

    it("lists the parts oldest first, undated last; missing ones say so", () => {
        const { cells } = open();
        expect(cells().map((c) => c.querySelector(".hoard-card__title")?.textContent)).toEqual([
            "The Matrix",
            "The Matrix Reloaded",
            "The Matrix Revolutions",
            "The Matrix Resurrections",
        ]);
        expect(cells().map((c) => c.querySelector(".hoard-card__status")?.textContent)).toEqual(["Completed", "Not added", "Not added", "Not added"]);
        expect(cells().map((c) => c.classList.contains("hoard-collection__part--missing"))).toEqual([false, true, true, true]);
    });

    it("opens the detail view of a part in the library and closes", () => {
        const { cell, openDetail, modal } = open();
        cell("The Matrix").click();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(openDetail).toHaveBeenCalledWith("Movie/The Matrix");
    });

    it("toggles a missing part and names the count on the add button", () => {
        const { cell, button } = open();
        expect(button(".hoard-collection__add").textContent).toBe("Add selected");
        expect(button(".hoard-collection__add").disabled).toBe(true);
        cell("The Matrix Reloaded").click();
        expect(cell("The Matrix Reloaded").classList.contains("is-selected")).toBe(true);
        expect(cell("The Matrix Reloaded").getAttribute("aria-pressed")).toBe("true");
        expect(button(".hoard-collection__add").textContent).toBe("Add 1 title");
        expect(button(".hoard-collection__add").disabled).toBe(false);
        cell("The Matrix Reloaded").click();
        expect(cell("The Matrix Reloaded").classList.contains("is-selected")).toBe(false);
        expect(button(".hoard-collection__add").textContent).toBe("Add selected");
    });

    it("selects all missing parts only, then none", () => {
        const { cells, button } = open();
        button(".hoard-collection__select").click();
        expect(cells().map((c) => c.classList.contains("is-selected"))).toEqual([false, true, true, true]);
        expect(button(".hoard-collection__add").textContent).toBe("Add 3 titles");
        expect(button(".hoard-collection__select").textContent).toBe("Select none");
        button(".hoard-collection__select").click();
        expect(cells().some((c) => c.classList.contains("is-selected"))).toBe(false);
    });

    it("offers no grouping", () => {
        const { el } = open();
        expect(el.querySelector("input[type='checkbox']")).toBeNull();
        expect(el.textContent).not.toMatch(/group/i);
    });

    it("adds the selection with progress, says how it went and repaints", async () => {
        let release: (r: PartsAdded) => void = () => undefined;
        let report: (current: number, total: number) => void = () => undefined;
        const { cell, button, store, el, addParts } = open({
            add: (_parts, onProgress) => {
                report = onProgress;
                return new Promise((r) => (release = r));
            },
        });
        cell("The Matrix Reloaded").click();
        cell("The Matrix Revolutions").click();
        button(".hoard-collection__add").click();
        expect(addParts.mock.calls[0]?.[0].map((p) => p.tmdbId)).toEqual([604, 605]);
        report(1, 2);
        expect(button(".hoard-collection__add").textContent).toBe("Adding 1/2…");
        expect(button(".hoard-collection__add").disabled).toBe(true);
        expect(button(".hoard-collection__select").disabled).toBe(true);
        cell("The Matrix Resurrections").click();
        expect(cell("The Matrix Resurrections").classList.contains("is-selected")).toBe(false);
        report(2, 2);
        expect(button(".hoard-collection__add").textContent).toBe("Adding 2/2…");
        store.map.set("Movie/R", movie({ id: "Movie/R", name: "The Matrix Reloaded", tmdbId: 604 }));
        store.map.set("Movie/V", movie({ id: "Movie/V", name: "The Matrix Revolutions", tmdbId: 605 }));
        store.emit();
        release({ added: 2, failed: 0 });
        await settle();
        expect(Notice.shown).toEqual(['Added 2 to "The Matrix Collection".']);
        expect(el.querySelector(".hoard-collection__meta")?.textContent).toBe("3 of 4 in your library");
        expect(cell("The Matrix Reloaded").classList.contains("hoard-collection__part--missing")).toBe(false);
        expect(button(".hoard-collection__add").textContent).toBe("Add selected");
        expect(el.querySelectorAll(".is-selected")).toHaveLength(0);
    });

    it("names the parts that could not be fetched, or that none could", async () => {
        const some = open({ add: () => Promise.resolve({ added: 1, failed: 2 }) });
        some.button(".hoard-collection__select").click();
        some.button(".hoard-collection__add").click();
        await settle();
        const none = open({ add: () => Promise.resolve({ added: 0, failed: 1 }) });
        none.cell("The Matrix Reloaded").click();
        none.button(".hoard-collection__add").click();
        await settle();
        expect(Notice.shown).toEqual(["Added 1; 2 could not be fetched.", "None of the titles could be fetched. Check your connection and try again."]);
    });

    it("logs an adder that throws and lets the user try again", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { cell, button } = open({ add: () => Promise.reject(new Error("x")) });
        cell("The Matrix Reloaded").click();
        button(".hoard-collection__add").click();
        await settle();
        expect(log).toHaveBeenCalled();
        expect(button(".hoard-collection__add").disabled).toBe(false);
    });

    it("hides the selection button when nothing is missing", () => {
        const { store, el } = open();
        for (const p of MATRIX.parts) store.map.set(`Movie/${p.tmdbId}`, movie({ id: `Movie/${p.tmdbId}`, name: p.title, tmdbId: p.tmdbId }));
        store.emit();
        expect(el.querySelector(".hoard-collection__select")).toBeNull();
        expect(el.querySelector(".hoard-collection__meta")?.textContent).toBe("4 of 4 in your library");
    });

    it("phone: marks the layout and stops listening on close", () => {
        const { modal, el, store } = open({ phone: true });
        expect(modal.modalEl.classList.contains("hoard-collection-modal")).toBe(true);
        expect(el.classList.contains("hoard-collection--phone")).toBe(true);
        modal.close();
        store.emit();
        expect(el.childElementCount).toBe(0);
    });
});
