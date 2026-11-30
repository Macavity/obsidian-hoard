import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { movie, series } from "../domain/entryFakes";
import type { Season, WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { ProgressView } from "./DetailModal";
import { type ProgressSettings, type SeasonFolds, progressMount } from "./progressSection";

const TODAY = "2026-11-24";
const PALETTE = ["#c1", "#c2", "#c3", "#c4", "#c5", "#c6", "#c7", "#c8"];

const SETTINGS: ProgressSettings = {
    seasonPalette: PALETTE,
    episodeNumbering: "absolute",
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: true,
    dateFormat: "european",
};

/** A custom property as set through setCssProps. */
const cssVar = (el: Element | null | undefined, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

class Store implements WatchlistRead {
    readonly map = new Map<string, WatchEntry>();
    list(): readonly WatchEntry[] {
        return [...this.map.values()];
    }
    get(id: string): WatchEntry | undefined {
        return this.map.get(id);
    }
    onChange(): () => void {
        return () => undefined;
    }
}

function fakeWriter() {
    return {
        create: vi.fn(),
        save: vi.fn(),
        setNotes: vi.fn(),
        readNotes: vi.fn(),
        remove: vi.fn(),
        queueSave: vi.fn((_before: WatchEntry, _after: WatchEntry): void => undefined),
        saveQuiet: vi.fn(),
        flush: vi.fn(() => Promise.resolve()),
        nameTaken: vi.fn(() => false),
    } satisfies WatchlistWrite;
}

function mount(entry: WatchEntry, opts: { settings?: Partial<ProgressSettings>; collapsed?: number[] } = {}) {
    const store = new Store();
    store.map.set(entry.id, entry);
    const writer = fakeWriter();
    const saved = new Map<string, readonly number[]>(opts.collapsed ? [[entry.id, opts.collapsed]] : []);
    const folds = { get: vi.fn((id: string) => saved.get(id) ?? []), set: vi.fn((id: string, c: readonly number[]) => void saved.set(id, c)) } satisfies SeasonFolds;
    const view = { edit: vi.fn((_change: (e: WatchEntry) => WatchEntry) => Promise.resolve()), showStats: vi.fn() } satisfies ProgressView;
    const settings = { ...SETTINGS, ...opts.settings };
    const host = document.body.createDiv();
    const make = progressMount(store, writer, { get: () => settings }, folds, () => TODAY);
    const section = make(host, entry.id, view);
    const remount = () => {
        section.destroy();
        host.empty();
        return make(host, entry.id, view);
    };
    return { section, host, store, writer, folds, view, remount };
}

const seasonEl = (host: HTMLElement, index: number): HTMLElement => {
    const el = host.querySelectorAll<HTMLElement>(".hoard-episodes__season")[index];
    if (!el) throw new Error(`no season ${index}`);
    return el;
};
const header = (host: HTMLElement, index: number): HTMLElement => seasonEl(host, index).querySelector<HTMLElement>(".hoard-episodes__header") ?? document.body;
const cells = (host: HTMLElement, index: number): HTMLElement[] => Array.from(seasonEl(host, index).querySelectorAll<HTMLElement>(".hoard-episodes__cell"));
const cell = (host: HTMLElement, index: number, episode: number): HTMLElement => {
    const el = cells(host, index)[episode - 1];
    if (!el) throw new Error(`no episode ${episode}`);
    return el;
};
const fill = (host: HTMLElement, index: number): HTMLElement => seasonEl(host, index).querySelector<HTMLElement>(".hoard-episodes__fill") ?? document.body;
const lastQueued = (writer: ReturnType<typeof fakeWriter>): { before: WatchEntry; after: WatchEntry } => {
    const call = writer.queueSave.mock.calls.at(-1);
    if (!call) throw new Error("nothing queued");
    return { before: call[0], after: call[1] };
};
const watchedOf = (e: WatchEntry, index: number): number[] => e.seasons[index]?.watched ?? [];

const nine = Array.from({ length: 9 }, (_, i) => i + 1);
const almostDone = (): WatchEntry => series([{ episodes: 10, watched: nine }], { id: "Series/Almost Done", name: "Almost Done" });
const twoSeasons = (s2: Partial<Season> = {}): WatchEntry =>
    series([
        { episodes: 9, watched: [1, 2, 3] },
        { episodes: 10, skipped: [4, 7], ...s2 },
    ]);

afterEach(() => {
    document.body.empty();
});

describe("progress section: all episodes skipped", () => {
    it("still shows the grid and a click there does not set Completed (progress G3)", () => {
        const { host, writer } = mount(series([{ episodes: 3, skipped: [1, 2, 3] }]));
        expect(cells(host, 0)).toHaveLength(3);
        cell(host, 0, 1).click();
        for (const [, after] of writer.queueSave.mock.calls) expect(after.status).not.toBe("Completed");
    });
});

describe("progress section: queue and flush", () => {
    it("toggles one episode through the queue and flushes on destroy", () => {
        const { section, host, writer } = mount(almostDone());
        cell(host, 0, 10).click();
        expect(writer.queueSave).toHaveBeenCalledTimes(1);
        expect(lastQueued(writer).after.status).toBe("Completed");
        expect(lastQueued(writer).after.dateFinished).toBe(TODAY);
        section.destroy();
        expect(writer.flush).toHaveBeenCalled();
    });

    it("logs a flush that fails on destroy", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { section, writer } = mount(almostDone());
        writer.flush.mockReturnValueOnce(Promise.reject(new Error("disk")));
        section.destroy();
        await vi.waitFor(() => expect(log).toHaveBeenCalled());
        log.mockRestore();
    });

    it("bundles quick clicks: each starts from the queued state, the reader's entry stays the base", () => {
        const entry = twoSeasons();
        const { host, writer, view } = mount(entry);
        cell(host, 0, 7).click();
        expect(watchedOf(lastQueued(writer).after, 0)).toEqual([1, 2, 3, 7]);
        expect(cell(host, 0, 7).textContent).toBe("✓");
        expect(view.showStats).toHaveBeenLastCalledWith(lastQueued(writer).after);
        cell(host, 0, 2).click();
        expect(lastQueued(writer).before).toBe(entry);
        expect(watchedOf(lastQueued(writer).after, 0)).toEqual([1, 3, 7]);
        expect(cell(host, 0, 2).textContent).toBe("2");
    });

    it("keeps the queued state through an unrelated refresh and drops it once the reader holds a new entry", () => {
        const entry = twoSeasons();
        const { section, host, store, view } = mount(entry);
        cell(host, 0, 4).click();
        section.refresh();
        expect(cell(host, 0, 4).textContent).toBe("✓");
        expect(view.showStats).toHaveBeenCalledTimes(2);
        store.map.set(entry.id, twoSeasons({ watched: [1] }));
        section.refresh();
        expect(cell(host, 0, 4).textContent).toBe("4");
        expect(cell(host, 1, 1).textContent).toBe("✓");
    });

    it("hands a click on an entry the reader dropped to the writer, which reports it, and keeps the grid as drawn", () => {
        const entry = almostDone();
        const { host, store, writer } = mount(entry);
        store.map.clear();
        cell(host, 0, 10).click();
        expect(writer.queueSave).toHaveBeenCalledTimes(1);
        expect(writer.queueSave.mock.calls[0]?.[0]).toBe(entry);
        expect(cell(host, 0, 10).textContent).toBe("10");
    });
});

describe("progress section: last watched", () => {
    const NOW = new Date("2026-11-24T10:00:00.000Z");
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(NOW);
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("stamps a new tick and a filled season, but not a tick taken back", () => {
        const { host, writer } = mount(twoSeasons());
        cell(host, 0, 2).click();
        expect(lastQueued(writer).after.lastWatched).toBe("");
        cell(host, 0, 2).click();
        expect(lastQueued(writer).after.lastWatched).toBe(NOW.toISOString());
        fill(host, 1).click();
        expect(lastQueued(writer).after.lastWatched).toBe(NOW.toISOString());
    });

    it("stamps a film marked as watched", () => {
        const { host, view } = mount(movie());
        host.querySelector<HTMLElement>(".hoard-episodes__mark-watched")?.click();
        expect(view.edit.mock.calls[0]?.[0](movie()).lastWatched).toBe(NOW.toISOString());
    });
});

describe("progress section: grid per season (R1, R10, R11)", () => {
    it("shows boxes per season with watched and skipped marks and the skip count", () => {
        const { host } = mount(twoSeasons());
        expect(cells(host, 0).map((c) => c.textContent)).toEqual(["✓", "✓", "✓", "4", "5", "6", "7", "8", "9"]);
        expect(header(host, 0).textContent).toContain("9 eps");
        expect(header(host, 1).textContent).toContain("10 eps (2 to skip)");
        expect(cell(host, 1, 4).textContent).toBe("—");
        expect(cell(host, 1, 7).textContent).toBe("—");
        expect(cell(host, 1, 7).classList.contains("is-skipped")).toBe(true);
        expect(cell(host, 0, 1).classList.contains("is-watched")).toBe(true);
    });

    it("names the absolute number in the tooltip, skipped ones as such", () => {
        const { host } = mount(twoSeasons());
        expect(cell(host, 1, 1).getAttribute("aria-label")).toBe("Episode 10");
        expect(cell(host, 1, 4).getAttribute("aria-label")).toBe("Episode 13 (skipped)");
    });

    it("numbers absolute or per season as the settings say", () => {
        expect(cell(mount(twoSeasons()).host, 1, 1).textContent).toBe("10");
        expect(cell(mount(twoSeasons(), { settings: { episodeNumbering: "per-season" } }).host, 1, 1).textContent).toBe("1");
    });

    it("colours the badges from the palette and starts over after its end", () => {
        const { host } = mount(series(Array.from({ length: 9 }, () => ({ episodes: 1 }))));
        const badges = Array.from(host.querySelectorAll(".hoard-episodes__badge"));
        expect(badges[0]?.textContent).toBe("Season 1");
        expect(cssVar(badges[1], "--hoard-episodes-season-color")).toBe("#c2");
        expect(cssVar(badges[8], "--hoard-episodes-season-color")).toBe("#c1");
        const plain = mount(series([{ episodes: 1 }]), { settings: { seasonPalette: [] } }).host;
        expect(cssVar(plain.querySelector(".hoard-episodes__badge"), "--hoard-episodes-season-color")).toBe("#888780");
    });

    it("shows an unreleased season as a header with its date and no grid", () => {
        const { host } = mount(twoSeasons({ releaseDate: "2099-03-01" }));
        expect(header(host, 1).textContent).toContain("01/03/2099");
        expect(header(host, 1).tagName).toBe("DIV");
        expect(cells(host, 1)).toHaveLength(0);
        expect(seasonEl(host, 1).querySelector(".hoard-episodes__fill")).toBeNull();
    });

    it("shows no seasons for a series without episodes, only the lock", () => {
        for (const entry of [series([{ episodes: 0 }]), series([])]) {
            const { host } = mount(entry);
            expect(host.querySelectorAll(".hoard-episodes__season")).toHaveLength(0);
            expect(host.querySelector(".hoard-lock-toggle")).not.toBeNull();
        }
    });

    it("shows the episode grid when the seasons arrive while the view is open", () => {
        const entry = series([]);
        const { section, host, store } = mount(entry);
        expect(host.querySelectorAll(".hoard-episodes__cell")).toHaveLength(0);
        store.map.set(entry.id, { ...entry, seasons: [{ name: "Season 1", episodes: 10, watched: [], skipped: [], releaseDate: "", malId: 0 }] });
        section.refresh();
        expect(host.querySelectorAll(".hoard-episodes__cell")).toHaveLength(10);
    });
});

describe("progress section: fill and collapse (R3, R4)", () => {
    it("fills a season, then clears it; the other season stays", () => {
        const entry = twoSeasons({ watched: [1, 2] });
        const { host, writer } = mount(entry);
        expect(fill(host, 1).textContent).toBe("✓");
        expect(fill(host, 1).getAttribute("aria-label")).toBe("Mark all episodes in this season as watched");
        fill(host, 1).click();
        expect(watchedOf(lastQueued(writer).after, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect(fill(host, 1).textContent).toBe("✗");
        expect(fill(host, 1).classList.contains("hoard-episodes__fill--clear")).toBe(true);
        fill(host, 1).click();
        expect(watchedOf(lastQueued(writer).after, 1)).toEqual([]);
        expect(watchedOf(lastQueued(writer).after, 0)).toEqual([1, 2, 3]);
    });

    it("collapses a season on a header click, remembers it and restores it on the next open", () => {
        const { host, folds, writer, remount } = mount(twoSeasons());
        expect(header(host, 0).getAttribute("aria-expanded")).toBe("true");
        header(host, 0).click();
        expect(cells(host, 0)).toHaveLength(0);
        expect(header(host, 0).getAttribute("aria-expanded")).toBe("false");
        expect(folds.set).toHaveBeenLastCalledWith("Series/Dark", [0]);
        remount();
        expect(cells(host, 0)).toHaveLength(0);
        expect(cells(host, 1)).toHaveLength(10);
        header(host, 0).click();
        expect(cells(host, 0)).toHaveLength(9);
        expect(folds.set).toHaveBeenLastCalledWith("Series/Dark", []);
        expect(writer.queueSave).not.toHaveBeenCalled();
    });

    it("repaints only open grids after a click", () => {
        const { host } = mount(twoSeasons(), { collapsed: [1] });
        fill(host, 0).click();
        expect(cells(host, 0).every((c) => c.textContent === "✓")).toBe(true);
        expect(cells(host, 1)).toHaveLength(0);
    });
});

describe("progress section: film (R9)", () => {
    it("shows Mark as watched and saves Completed with today through the view", () => {
        const { host, view, writer } = mount(movie({ priority: "Medium" }));
        const button = host.querySelector<HTMLElement>(".hoard-episodes__mark-watched");
        expect(button?.textContent).toBe("Mark as watched");
        expect(host.querySelector(".hoard-episodes__grid")).toBeNull();
        button?.click();
        const change = view.edit.mock.calls[0]?.[0];
        expect(change?.(movie({ priority: "Medium" }))).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
        expect(writer.queueSave).not.toHaveBeenCalled();
    });

    it("calls a film Completed by the pill watched; the second click takes it back", () => {
        const { host, view, store, section } = mount(movie({ status: "Completed", dateFinished: "2026-01-05" }));
        const button = host.querySelector<HTMLElement>(".hoard-episodes__mark-watched");
        expect(button?.textContent).toBe("Watched");
        expect(button?.getAttribute("aria-pressed")).toBe("true");
        button?.click();
        const change = view.edit.mock.calls[0]?.[0];
        const after = change?.(movie({ status: "Completed", dateFinished: "2026-01-05" }));
        expect(after).toMatchObject({ status: "Watching", dateFinished: "" });
        if (after) store.map.set(after.id, after);
        section.refresh();
        expect(host.querySelector(".hoard-episodes__mark-watched")?.textContent).toBe("Mark as watched");
    });

    it("draws nothing for an entry that is gone", () => {
        const { host, store, section } = mount(movie());
        store.map.clear();
        section.refresh();
        expect(host.childElementCount).toBe(0);
    });
});

describe("progress section: seasons lock", () => {
    const lock = (host: HTMLElement): HTMLElement | null => host.querySelector<HTMLElement>(".hoard-lock-toggle");

    it("shows the lock of a series with seasons and saves the flipped flag through the view", () => {
        const { host, view } = mount(twoSeasons());
        const el = lock(host);
        expect(el?.getAttribute("aria-pressed")).toBe("false");
        el?.click();
        const change = view.edit.mock.calls.at(-1)?.[0];
        expect(change?.(twoSeasons()).seasonsLocked).toBe(true);
    });

    it("shows a locked entry as locked and repaints on refresh", () => {
        const { host, section, store } = mount(twoSeasons({}));
        store.map.set("Series/Dark", { ...twoSeasons(), seasonsLocked: true });
        section.refresh();
        expect(lock(host)?.getAttribute("aria-pressed")).toBe("true");
    });

    it("is not shown for a film, but for a locked series without seasons", () => {
        expect(lock(mount(movie()).host)).toBeNull();
        expect(lock(mount({ ...series([]), seasonsLocked: true }).host)?.getAttribute("aria-pressed")).toBe("true");
    });
});
