import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import { setLanguage } from "../../../shared/i18n";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import type { DetailGaps, GapCounts } from "../../../design-system/GapIcons";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { type SourceData, emptySourceData } from "../domain/sourceData";
import type { RefreshOutcome } from "../services/SourceRefreshService";
import type { DetailCollections, DetailSettings, DetailSources } from "./detailContext";
import { type DetailActions, DetailModal, type ProgressSection, type ProgressView } from "./DetailModal";

/** A custom property as set through setCssProps. */
const cssVar = (el: Element | null | undefined, name: string): string => new RegExp(`${name}:\\s*([^;]+)`).exec(el?.getAttribute("style") ?? "")?.[1]?.trim() ?? "";

const SETTINGS: DetailSettings = {
    typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75", Comics: "#7F77DD", Books: "#b" },
    statusColors: { "Watching": "#s1", "Plan to watch": "#s2", "Completed": "#s3", "To be released": "#s4", "Dropped": "#s5" },
    coloredTypeBadges: true,
    watchPlatforms: [{ name: "Netflix", color: "#e50914" }],
    priorities: [
        { name: "Low", color: "#p1" },
        { name: "Medium", color: "#p2" },
        { name: "High", color: "#p3" },
    ],
    ratingTiers: [
        { label: "Poor", color: "#r1" },
        { label: "Fair", color: "#r2" },
        { label: "Good", color: "#r3" },
        { label: "Great", color: "#r4" },
        { label: "Masterpiece", color: "#r5" },
    ],
    halfStarRatings: false,
    dateFormat: "european",
};

/** The reader's entries; `emit` notifies like a batch of vault changes. */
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

/** A writer that applies saves to the store; a new name moves the entry to `<Type>/<name>`. */
function fakeWriter(store: Store, notes: Map<string, string>) {
    return {
        create: vi.fn(),
        save: vi.fn((before: WatchEntry, after: WatchEntry) => {
            const id = after.name === before.name ? before.id : `${after.type}/${after.name}`;
            store.map.delete(before.id);
            store.map.set(id, { ...after, id });
            return Promise.resolve({ id, ok: true });
        }),
        setNotes: vi.fn((id: string, text: string) => {
            notes.set(id, text);
            return Promise.resolve();
        }),
        readNotes: vi.fn((id: string) => Promise.resolve(notes.get(id) ?? "")),
        remove: vi.fn((id: string) => {
            store.map.delete(id);
            return Promise.resolve();
        }),
        queueSave: vi.fn(),
        saveQuiet: vi.fn((before: WatchEntry, after: WatchEntry) => {
            store.map.set(before.id, after);
            return Promise.resolve({ id: before.id, ok: true });
        }),
        flush: vi.fn(() => Promise.resolve()),
        nameTaken: vi.fn(() => false),
    } satisfies WatchlistWrite;
}

/** A cache with nothing in it, for tests that are not about source data. */
const NO_SOURCES: DetailSources = { data: () => undefined, onChange: () => () => undefined, refreshDue: () => undefined, refresh: () => Promise.resolve("noid") };

/** No TMDB key: films show the collection button disabled, nothing is asked. */
const NO_COLLECTIONS: DetailCollections = { hasKey: () => false, find: () => Promise.resolve({ status: "nokey" }), open: () => undefined };

/** Gaps per entry id that tests can change; `emit` notifies like a cache change. */
function fakeGaps(initial: Record<string, GapCounts>) {
    const counts = { ...initial };
    const listeners = new Set<() => void>();
    const open = vi.fn();
    const gaps: DetailGaps = {
        counts: (id) => counts[id] ?? { fillable: 0, elsewhere: 0 },
        onChange: (cb) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        open,
        texts: { fillable: (n) => `fillable ${n}`, elsewhere: (n) => `elsewhere ${n}` },
    };
    return {
        gaps,
        open,
        listeners,
        set(id: string, next: GapCounts) {
            counts[id] = next;
            for (const cb of listeners) cb();
        },
    };
}

const modals: DetailModal[] = [];

function openDetail(entry: WatchEntry, opts: { phone?: boolean; notes?: string; settings?: Partial<DetailSettings>; confirm?: boolean; noteExists?: boolean; sources?: DetailSources; collections?: DetailCollections; gaps?: DetailGaps } = {}) {
    const store = new Store();
    store.map.set(entry.id, entry);
    const notes = new Map([[entry.id, opts.notes ?? ""]]);
    const writer = fakeWriter(store, notes);
    const progress = { refresh: vi.fn(), destroy: vi.fn() } satisfies ProgressSection;
    let view: ProgressView | null = null;
    const mountProgress = vi.fn((host: HTMLElement, _id: string, v: ProgressView) => {
        host.createDiv({ cls: "x-progress" });
        view = v;
        return progress;
    });
    const actions = {
        openEdit: vi.fn(),
        openNote: vi.fn(() => opts.noteExists ?? true),
        confirmRemove: vi.fn(() => Promise.resolve(opts.confirm ?? true)),
        renamed: vi.fn(),
        removed: vi.fn(),
        addCredit: vi.fn(),
        searchCredit: vi.fn(),
        ...(opts.gaps ? { gaps: opts.gaps } : {}),
    } satisfies DetailActions;
    const settings = { ...SETTINGS, ...opts.settings };
    const modal = new DetailModal({} as App, entry, store, writer, { get: () => settings }, actions, () => opts.phone ?? false, mountProgress, opts.sources ?? NO_SOURCES, opts.collections ?? NO_COLLECTIONS);
    modals.push(modal);
    modal.open();
    const progressView = (): ProgressView => {
        if (!view) throw new Error("no progress section mounted");
        return view;
    };
    return { modal, store, writer, notes, actions, progress, mountProgress, progressView, el: modal.contentEl };
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const q = <T extends HTMLElement = HTMLElement>(el: HTMLElement, sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`missing ${sel}`);
    return found;
};
const text = (el: HTMLElement, sel: string): string => el.querySelector(sel)?.textContent ?? "";
const lastSave = (writer: ReturnType<typeof fakeWriter>): { before: WatchEntry; after: WatchEntry } => {
    const call = writer.save.mock.calls.at(-1);
    if (!call) throw new Error("nothing saved");
    return { before: call[0], after: call[1] };
};
const menuTitles = (): string[] => Menu.lastShown?.items.map((i) => i.title) ?? [];

async function pick(el: HTMLElement, pill: string, title: string): Promise<void> {
    q(el, pill).click();
    const item = Menu.lastShown?.items.find((i) => i.title === title);
    if (!item) throw new Error(`no option ${title} in ${menuTitles().join(", ")}`);
    item.trigger();
    await settle();
}

function typeNotes(el: HTMLElement, value: string): HTMLTextAreaElement {
    const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
    field.value = value;
    field.dispatchEvent(new Event("input"));
    return field;
}

function dateInput(el: HTMLElement, index: number): HTMLInputElement {
    const input = el.querySelectorAll<HTMLInputElement>(".hoard-detail__date input")[index];
    if (!input) throw new Error("no date field");
    return input;
}

async function enterDate(el: HTMLElement, index: number, value: string): Promise<void> {
    const input = dateInput(el, index);
    input.value = value;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await settle();
}

async function rename(el: HTMLElement, value: string, key = "Enter"): Promise<void> {
    q(el, ".hoard-detail__title").click();
    const input = q<HTMLInputElement>(el, ".hoard-detail__title-input");
    input.value = value;
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    await settle();
}

const dark = (): WatchEntry => series([{ episodes: 12, watched: [1, 2, 3] }], { url: "https://example.com/s", runtime: 50 });

afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    document.body.empty();
    Menu.lastShown = null;
    Notice.shown.length = 0;
    setLanguage("en");
});

describe("DetailModal head (R1)", () => {
    it("shows placeholder, title, type badge, both pills, link, note button and statistics", () => {
        const { el } = openDetail(dark());
        expect(el.classList.contains("hoard-detail")).toBe(true);
        expect(text(el, ".hoard-detail__cover-placeholder")).toBe("D");
        expect(text(el, ".hoard-detail__title")).toBe("Dark");
        expect(text(el, ".hoard-detail__badges .hoard-badge")).toBe("Series");
        expect(text(el, ".hoard-detail__status")).toBe("Watching");
        expect(text(el, ".hoard-detail__priority")).toBe("No priority");
        expect(q(el, ".hoard-detail__link").getAttribute("href")).toBe("https://example.com/s");
        expect(el.querySelector(".hoard-detail__open-note")).not.toBeNull();
        expect(el.querySelector(".hoard-detail__stats")).not.toBeNull();
    });

    it("has no link icon without a link", () => {
        const { el } = openDetail(movie());
        expect(el.querySelector(".hoard-detail__link")).toBeNull();
    });

    it("links and loads only web addresses: no link icon and no cover image for other schemes", () => {
        for (const address of ["javascript:alert(1)", "file:///etc/passwd", "obsidian://open?vault=x", "httpx://example.com"]) {
            const { el } = openDetail(movie({ url: address, cover: address }));
            expect(el.querySelector(".hoard-detail__link")).toBeNull();
            expect(el.querySelector(".hoard-detail__cover-image")).toBeNull();
        }
        expect(openDetail(movie({ url: "HTTP://example.com" })).el.querySelector(".hoard-detail__link")).not.toBeNull();
    });

    it("shows the type as a badge that opens nothing, coloured as the settings say", () => {
        const { el } = openDetail(movie());
        const badge = q(el, ".hoard-detail__badges .hoard-badge");
        expect(badge.tagName).toBe("SPAN");
        expect(badge.textContent).toBe("Movie");
        expect(cssVar(badge, "--hoard-badge-color")).toBe("#378ADD");
        badge.click();
        expect(Menu.lastShown).toBeNull();
        const plain = openDetail(movie(), { settings: { coloredTypeBadges: false } }).el;
        expect(q(plain, ".hoard-detail__badges .hoard-badge").classList.contains("hoard-badge--colored")).toBe(false);
    });

    it("shows the cover from a web address and falls back to the placeholder when it fails", () => {
        const { el } = openDetail(movie({ cover: "https://img.example/heat.jpg" }));
        const img = q<HTMLImageElement>(el, ".hoard-detail__cover-image");
        expect(img.getAttribute("src")).toBe("https://img.example/heat.jpg");
        img.dispatchEvent(new Event("error"));
        expect(el.querySelector(".hoard-detail__cover-image")).toBeNull();
        expect(el.querySelector(".hoard-detail__cover--image")).toBeNull();
        expect(openDetail(movie({ cover: "Covers/heat.jpg", name: " " })).el.querySelector(".hoard-detail__cover-image")).toBeNull();
    });
});

describe("DetailModal title (R2)", () => {
    it("renames to the trimmed text on Enter; Open note then leads to the renamed note", async () => {
        const { el, writer, actions } = openDetail(dark());
        await rename(el, " Dark (2017) ");
        expect(writer.save).toHaveBeenCalledTimes(1);
        expect(lastSave(writer).after.name).toBe("Dark (2017)");
        expect(text(el, ".hoard-detail__title")).toBe("Dark (2017)");
        q(el, ".hoard-detail__open-note").click();
        expect(actions.openNote).toHaveBeenCalledWith("Series/Dark (2017)");
    });

    it("hands the new id to the progress section after a rename and reports the rename", async () => {
        const { el, mountProgress, progress, actions } = openDetail(dark());
        expect(mountProgress).toHaveBeenCalledWith(expect.any(HTMLElement), "Series/Dark", expect.anything());
        await rename(el, "Dark (2017)");
        expect(progress.destroy).toHaveBeenCalledTimes(1);
        expect(mountProgress).toHaveBeenLastCalledWith(expect.any(HTMLElement), "Series/Dark (2017)", expect.anything());
        expect(el.querySelectorAll(".x-progress")).toHaveLength(1);
        expect(actions.renamed).toHaveBeenCalledWith("Series/Dark", "Series/Dark (2017)");
    });

    it("keeps the title on Escape, an empty or an unchanged text", async () => {
        const { el, writer } = openDetail(dark());
        await rename(el, "Other", "Escape");
        await rename(el, "   ");
        await rename(el, "Dark");
        expect(writer.save).not.toHaveBeenCalled();
        expect(text(el, ".hoard-detail__title")).toBe("Dark");
    });

    it("hands an edit of an entry removed meanwhile to the writer, which reports it, and keeps the old title", async () => {
        const { el, store, writer } = openDetail(dark());
        store.map.clear();
        writer.save.mockResolvedValueOnce({ id: "Series/Dark", ok: false });
        await rename(el, "Gone");
        expect(lastSave(writer).before.name).toBe("Dark");
        expect(lastSave(writer).after.name).toBe("Gone");
        expect(text(el, ".hoard-detail__title")).toBe("Dark");
    });
});

describe("DetailModal status (R3, R8)", () => {
    it("offers the four pickable statuses and saves the pick", async () => {
        const { el, writer } = openDetail(dark());
        q(el, ".hoard-detail__status").click();
        expect(menuTitles()).toEqual(["Watching", "Plan to watch", "Completed", "Dropped"]);
        await pick(el, ".hoard-detail__status", "Dropped");
        expect(lastSave(writer).after.status).toBe("Dropped");
        expect(text(el, ".hoard-detail__status")).toBe("Dropped");
        expect(cssVar(q(el, ".hoard-detail__status"), "--hoard-pill-color")).toBe("#s5");
    });

    it("sets the status by hand without touching episodes or the finish date", async () => {
        const { el, writer } = openDetail(series([{ episodes: 12, watched: [1, 2, 3] }], { priority: "High" }));
        await pick(el, ".hoard-detail__status", "Completed");
        const after = lastSave(writer).after;
        expect(after.status).toBe("Completed");
        expect(after.priority).toBe("");
        expect(after.seasons[0]?.watched).toHaveLength(3);
        expect(after.dateFinished).toBe("");
        expect(after.lastWatched).not.toBe("");
        expect(text(el, ".hoard-detail__priority")).toBe("No priority");
    });

    it("does not stamp Last Watched for a status other than Completed", async () => {
        const { el, writer } = openDetail(movie());
        await pick(el, ".hoard-detail__status", "Dropped");
        expect(lastSave(writer).after.lastWatched).toBe("");
    });

    it("leaves To be released for any status, the release date stays", async () => {
        const { el, writer } = openDetail(movie({ status: "To be released", releaseDate: "2026-11-23" }));
        expect(text(el, ".hoard-detail__status")).toBe("To be released");
        await pick(el, ".hoard-detail__status", "Watching");
        expect(lastSave(writer).after).toMatchObject({ status: "Watching", releaseDate: "2026-11-23" });
    });

    it("shows a status outside the vocabulary as written in the neutral colour", () => {
        const { el } = openDetail(movie({ status: "Rewatching" }));
        const pill = q(el, ".hoard-detail__status");
        expect(pill.textContent).toBe("Rewatching");
        expect(cssVar(pill, "--hoard-pill-color")).toBe("#888780");
        pill.click();
        expect(menuTitles()).toHaveLength(4);
    });

    it("runs saves one after another, each from the state the one before left", async () => {
        const { el, writer } = openDetail(movie());
        q(el, ".hoard-detail__rating .hoard-star-rating__star").click();
        await pick(el, ".hoard-detail__status", "Dropped");
        expect(writer.flush).toHaveBeenCalledTimes(2);
        expect(writer.save.mock.calls[1]?.[0].rating).toBe(1);
    });
});

describe("DetailModal priority (R4)", () => {
    it("offers the priorities and no priority, and saves the pick in its colour", async () => {
        const { el, writer } = openDetail(dark());
        expect(q(el, ".hoard-detail__priority").classList.contains("hoard-pill--muted")).toBe(true);
        q(el, ".hoard-detail__priority").click();
        expect(menuTitles()).toEqual(["Low", "Medium", "High", "No priority"]);
        await pick(el, ".hoard-detail__priority", "High");
        expect(lastSave(writer).after.priority).toBe("High");
        expect(cssVar(q(el, ".hoard-detail__priority"), "--hoard-pill-color")).toBe("#p3");
        await pick(el, ".hoard-detail__priority", "No priority");
        expect(lastSave(writer).after.priority).toBe("");
    });

    it("keeps the priority empty while Completed", async () => {
        const { el, writer } = openDetail(movie({ status: "Completed" }));
        await pick(el, ".hoard-detail__priority", "High");
        expect(lastSave(writer).after.priority).toBe("");
    });

    it("shows a priority outside the vocabulary in the neutral colour", () => {
        const { el } = openDetail(movie({ priority: "Urgent" }));
        expect(text(el, ".hoard-detail__priority")).toBe("Urgent");
        expect(cssVar(q(el, ".hoard-detail__priority"), "--hoard-pill-color")).toBe("#888780");
    });
});

describe("DetailModal rating (R5)", () => {
    it("saves a click on the third star and shows the third tier", async () => {
        const { el, writer } = openDetail(movie());
        el.querySelectorAll<HTMLElement>(".hoard-detail__rating .hoard-star-rating__star")[2]?.click();
        await settle();
        expect(lastSave(writer).after.rating).toBe(3);
        expect(text(el, ".hoard-star-rating__label")).toBe("Good");
    });

    it("hands a rating to the writer when the reader dropped the entry (invalid YAML, careful-writing R5) and keeps the old one", async () => {
        const { el, store, writer } = openDetail(dark());
        store.map.clear();
        writer.save.mockResolvedValueOnce({ id: "Series/Dark", ok: false });
        el.querySelectorAll<HTMLElement>(".hoard-detail__rating .hoard-star-rating__star")[2]?.click();
        await settle();
        expect(lastSave(writer).after.rating).toBe(3);
        expect(text(el, ".hoard-star-rating__label")).not.toBe("Good");
        writer.save.mockResolvedValueOnce({ id: "Series/Dark", ok: false });
        await rename(el, "Other");
        expect(lastSave(writer).before.rating).toBe(0);
    });

    it("shows a labelled rating section on desktop", () => {
        const { el } = openDetail(movie());
        expect(text(el, ".hoard-detail__rating-section .hoard-detail__label")).toBe("Rating");
    });
});

describe("DetailModal notes (R6)", () => {
    it("shows the text of the note and saves it when the field is left", async () => {
        const { el, writer } = openDetail(dark(), { notes: "Wait for season 2" });
        await settle();
        const field = typeNotes(el, "Wait for season 2 Tip from Jo.");
        expect(q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input").value).toBe("Wait for season 2 Tip from Jo.");
        field.dispatchEvent(new FocusEvent("blur"));
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Series/Dark", "Wait for season 2 Tip from Jo.");
    });

    it("saves the notes field on close, not only on blur", async () => {
        const { modal, writer, el } = openDetail(movie());
        await settle();
        typeNotes(el, "great");
        modal.close();
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Movie/Heat", "great");
    });

    it("writes nothing when the field is left unchanged, nor on close after a blur saved it", async () => {
        const { modal, el, writer } = openDetail(movie(), { notes: "same" });
        await settle();
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        field.dispatchEvent(new FocusEvent("blur"));
        typeNotes(el, "new").dispatchEvent(new FocusEvent("blur"));
        modal.close();
        await settle();
        expect(writer.setNotes).toHaveBeenCalledTimes(1);
    });

    it("keeps what the user typed before the note was read", async () => {
        const { el } = openDetail(movie(), { notes: "from file" });
        typeNotes(el, "typed");
        await settle();
        expect(q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input").value).toBe("typed");
    });

    it("logs a note that cannot be read", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const store = new Store();
        const entry = movie();
        store.map.set(entry.id, entry);
        const writer = { ...fakeWriter(store, new Map()), readNotes: vi.fn(() => Promise.reject(new Error("io"))) };
        const actions = { openEdit: vi.fn(), openNote: vi.fn(() => true), confirmRemove: vi.fn(() => Promise.resolve(false)), renamed: vi.fn(), removed: vi.fn(), addCredit: vi.fn(), searchCredit: vi.fn() };
        const modal = new DetailModal({} as App, entry, store, writer, { get: () => SETTINGS }, actions, () => false, () => ({ refresh: vi.fn(), destroy: vi.fn() }), NO_SOURCES, NO_COLLECTIONS);
        modals.push(modal);
        modal.open();
        await settle();
        expect(log).toHaveBeenCalled();
        log.mockRestore();
    });
});

describe("DetailModal dates (R7, R8)", () => {
    it("has no today button next to the date fields", () => {
        const { modal } = openDetail(movie());
        expect(modal.contentEl.querySelector(".hoard-date-today")).toBeNull();
        expect(modal.contentEl.querySelectorAll(".hoard-detail__date button")).toHaveLength(0);
    });

    it("saves a typed start date in the format of the settings as ISO", async () => {
        const { el, writer } = openDetail(movie());
        await enterDate(el, 0, "5.3.2026");
        expect(lastSave(writer).after.dateStarted).toBe("2026-03-05");
        expect(dateInput(el, 0).value).toBe("05/03/2026");
    });

    it("sets today as watched date through the calendar", async () => {
        const { el, writer } = openDetail(movie());
        dateInput(el, 1).click();
        const today = Array.from(document.querySelectorAll<HTMLElement>(".hoard-date-picker__footer button"))[0];
        today?.click();
        await settle();
        expect(lastSave(writer).after.dateFinished).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(document.querySelector(".hoard-date-picker__panel")).toBeNull();
    });

    it("sets To be released when a future release date is entered", async () => {
        const { modal, writer } = openDetail(movie());
        await enterDate(modal.contentEl, 2, "2099-01-01");
        expect(lastSave(writer).after).toMatchObject({ releaseDate: "2099-01-01", status: "To be released" });
        expect(text(modal.contentEl, ".hoard-detail__status")).toBe("To be released");
    });

    it("keeps the status when the release date is cleared or lies in the past", async () => {
        const { el, writer } = openDetail(movie({ status: "To be released", releaseDate: "2099-01-01" }));
        await enterDate(el, 2, "");
        expect(lastSave(writer).after).toMatchObject({ releaseDate: "", status: "To be released" });
        const dropped = openDetail(movie({ status: "Dropped", releaseDate: "2099-01-01" }));
        await enterDate(dropped.el, 2, "2020-01-01");
        expect(lastSave(dropped.writer).after.status).toBe("Dropped");
    });

    it("gives a series its own release date and leaves the seasons alone", async () => {
        const entry = series([{ episodes: 8, watched: [1], releaseDate: "2020-01-01" }, { episodes: 8 }]);
        const { el, writer } = openDetail(entry);
        await enterDate(el, 2, "2099-05-01");
        const after = lastSave(writer).after;
        expect(after).toMatchObject({ releaseDate: "2099-05-01", status: "To be released" });
        expect(after.seasons).toEqual(entry.seasons);
    });

    it("shows an old free-text release date as written", () => {
        const { el } = openDetail(movie({ releaseDate: "Spring 2020" }));
        expect(dateInput(el, 2).value).toBe("Spring 2020");
    });
});

describe("DetailModal statistics (R9)", () => {
    it("shows time left, watched time, episodes and percent", () => {
        const { el } = openDetail(series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50 }));
        const values = Array.from(el.querySelectorAll(".hoard-detail__stat-value"), (v) => v.textContent);
        expect(values).toEqual(["12h 30m", "3h 20m", "4 / 19", "21%"]);
    });

    it("has no episode figure for a film", () => {
        const { el } = openDetail(movie({ runtime: 116, status: "Completed" }));
        const values = Array.from(el.querySelectorAll(".hoard-detail__stat-value"), (v) => v.textContent);
        expect(values).toEqual(["0m", "1h 56m", "100%"]);
    });

    it("follows changes made elsewhere and refreshes the progress section", () => {
        const { el, store, progress } = openDetail(series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50 }));
        const current = store.map.get("Series/Dark");
        if (current) store.map.set("Series/Dark", { ...current, seasons: [{ ...current.seasons[0]!, watched: [1, 2, 3, 4, 5] }] });
        store.emit();
        expect(Array.from(el.querySelectorAll(".hoard-detail__stat-value"), (v) => v.textContent)[2]).toBe("5 / 19");
        expect(progress.refresh).toHaveBeenCalled();
    });
});

describe("DetailModal progress view (progress R6, R9)", () => {
    it("saves through the view: status pill and watched date follow at once", async () => {
        const { el, writer, progressView, progress } = openDetail(movie({ priority: "High" }));
        await progressView().edit((e) => ({ ...e, status: "Completed", priority: "", dateFinished: "2026-11-25" }));
        expect(writer.flush).toHaveBeenCalled();
        expect(lastSave(writer).after.status).toBe("Completed");
        expect(text(el, ".hoard-detail__status")).toBe("Completed");
        expect(text(el, ".hoard-detail__priority")).toBe("No priority");
        expect(dateInput(el, 1).value).toBe("25/11/2026");
        expect(progress.refresh).toHaveBeenCalled();
        await progressView().edit((e) => ({ ...e, status: "Watching", dateFinished: "" }));
        expect(dateInput(el, 1).value).toBe("");
    });

    it("paints the statistics from a queued state, the pills stay", () => {
        const { el, progressView } = openDetail(series([{ episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9] }], { runtime: 50 }));
        progressView().showStats(series([{ episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }], { runtime: 50, status: "Completed" }));
        expect(Array.from(el.querySelectorAll(".hoard-detail__stat-value"), (v) => v.textContent)[2]).toBe("10 / 10");
        expect(text(el, ".hoard-detail__status")).toBe("Watching");
    });

    it("paints no statistics once closed", () => {
        const { modal, progressView } = openDetail(dark());
        modal.close();
        expect(() => progressView().showStats(dark())).not.toThrow();
    });
});

describe("DetailModal open note, remove, edit (R10–R12)", () => {
    it("opens the note and closes", () => {
        const { el, actions, modal } = openDetail(dark());
        q(el, ".hoard-detail__open-note").click();
        expect(actions.openNote).toHaveBeenCalledWith("Series/Dark");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("stays open with a notice when the note is gone", () => {
        const { el, modal } = openDetail(dark(), { noteExists: false });
        q(el, ".hoard-detail__open-note").click();
        expect(modal.containerEl.isConnected).toBe(true);
        expect(Notice.shown).toEqual(["The note of this entry no longer exists."]);
    });

    it("keeps note and view when the question is cancelled", async () => {
        const { el, writer, modal, actions } = openDetail(dark(), { confirm: false });
        q(el, ".hoard-detail__footer .mod-warning").click();
        await settle();
        expect(actions.confirmRemove).toHaveBeenCalledWith("Dark");
        expect(writer.remove).not.toHaveBeenCalled();
        expect(modal.containerEl.isConnected).toBe(true);
        expect(actions.removed).not.toHaveBeenCalled();
    });

    it("moves the note to the trash after confirmation and closes without saving the notes", async () => {
        const { el, writer, modal, actions } = openDetail(dark());
        await settle();
        typeNotes(el, "unsaved");
        q(el, ".hoard-detail__footer .mod-warning").click();
        await settle();
        await settle();
        expect(writer.remove).toHaveBeenCalledWith("Series/Dark");
        expect(modal.containerEl.isConnected).toBe(false);
        expect(writer.setNotes).not.toHaveBeenCalled();
        expect(actions.removed).toHaveBeenCalledWith("Series/Dark");
    });

    it("logs a remove that fails", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { el, actions } = openDetail(dark());
        actions.confirmRemove.mockReturnValueOnce(Promise.reject(new Error("x")));
        q(el, ".hoard-detail__footer .mod-warning").click();
        await settle();
        expect(log).toHaveBeenCalled();
        log.mockRestore();
    });

    it("closes and opens the edit form for the entry", () => {
        const { el, actions, modal } = openDetail(dark());
        q(el, ".hoard-detail__footer .mod-cta").click();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(actions.openEdit).toHaveBeenCalledWith("Series/Dark");
    });

    it("has the footer as the last part, below the dates (R14)", () => {
        const { el } = openDetail(dark());
        expect(el.lastElementChild?.classList.contains("hoard-detail__footer")).toBe(true);
    });

    it("logs a save that fails and keeps saving afterwards", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { el, writer } = openDetail(movie());
        writer.save.mockReturnValueOnce(Promise.reject(new Error("disk")));
        await pick(el, ".hoard-detail__status", "Dropped");
        await pick(el, ".hoard-detail__status", "Watching");
        expect(log).toHaveBeenCalled();
        expect(lastSave(writer).after.status).toBe("Watching");
        log.mockRestore();
    });

    it("removes its listener and the progress section on close", () => {
        const { modal, progress, store, el } = openDetail(dark());
        modal.close();
        store.emit();
        expect(progress.destroy).toHaveBeenCalled();
        expect(progress.refresh).not.toHaveBeenCalled();
        expect(el.childElementCount).toBe(0);
    });
});

describe("DetailModal phone layout (R13)", () => {
    it("puts cover, title and stars in one row without a rating label, badges and a stat line below", () => {
        const { el } = openDetail(series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50 }), { phone: true });
        expect(el.classList.contains("hoard-detail--phone")).toBe(true);
        const top = q(el, ".hoard-detail__header-top");
        expect(top.querySelector(".hoard-detail__cover")).not.toBeNull();
        expect(top.querySelector(".hoard-detail__title")).not.toBeNull();
        expect(top.querySelectorAll(".hoard-star-rating__star")).toHaveLength(5);
        expect(el.querySelector(".hoard-detail__rating-section")).toBeNull();
        expect(top.querySelector(".hoard-detail__badges")).toBeNull();
        expect(text(el, ".hoard-detail__stat-line")).toBe("12h 30m left · 3h 20m watched · 4/19 eps");
        expect(text(el, ".hoard-detail__percent-line")).toBe("21% watched");
    });

    it("leaves out the episodes of a film on the phone", () => {
        const { el } = openDetail(movie({ runtime: 116 }), { phone: true });
        expect(text(el, ".hoard-detail__stat-line")).toBe("1h 56m left · 0m watched");
    });
});

describe("DetailModal bilingual and settings gaps", () => {
    it("shows pills in German but saves English values; a custom priority stays as written (bilingual-ui R5)", async () => {
        setLanguage("de");
        const { el, writer } = openDetail(movie());
        q(el, ".hoard-detail__status").click();
        expect(menuTitles()).toContain("Abgeschlossen");
        await pick(el, ".hoard-detail__status", "Abgeschlossen");
        expect(lastSave(writer).after.status).toBe("Completed");
        expect(text(el, ".hoard-detail__status")).toBe("Abgeschlossen");
        const custom = openDetail(movie({ priority: "Urgent" })).el;
        expect(text(custom, ".hoard-detail__priority")).toBe("Urgent");
    });

    it("leaves a user rating tier label untranslated in German (bilingual-ui G5)", () => {
        setLanguage("de");
        const { el } = openDetail(movie({ rating: 3 }));
        expect(text(el, ".hoard-star-rating__label")).toBe("Good");
    });

    it("colours the letter placeholder with the type colour and follows a changed colour on reopen (settings R11)", () => {
        const typeColors = { ...SETTINGS.typeColors };
        const first = openDetail(movie(), { settings: { typeColors } });
        expect(cssVar(q(first.el, ".hoard-detail__cover-placeholder"), "--hoard-detail-cover-color")).toBe("#378ADD");
        first.modal.close();
        typeColors.Movie = "#123456";
        const again = openDetail(movie(), { settings: { typeColors } });
        expect(cssVar(q(again.el, ".hoard-detail__cover-placeholder"), "--hoard-detail-cover-color")).toBe("#123456");
    });

    it("shows a stored date in the chosen format and saves nothing (settings R14)", () => {
        const american = openDetail(movie({ dateStarted: "2026-03-05" }), { settings: { dateFormat: "american" } });
        expect(dateInput(american.el, 0).value).toBe("03/05/2026");
        expect(american.writer.save).not.toHaveBeenCalled();
        const iso = openDetail(movie({ dateStarted: "2026-03-05" }), { settings: { dateFormat: "iso" } });
        expect(dateInput(iso.el, 0).value).toBe("2026-03-05");
    });

    it("grows the notes field to its scroll height (detail-view R6)", () => {
        const { el } = openDetail(movie());
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        Object.defineProperty(field, "scrollHeight", { configurable: true, value: 137 });
        field.dispatchEvent(new Event("input"));
        expect(cssVar(field, "--hoard-detail-notes-height")).toBe("137px");
    });

    it("renames to a name another entry has without asking (detail-view G2)", async () => {
        const { el, writer, actions } = openDetail(dark());
        writer.nameTaken.mockReturnValue(true);
        await rename(el, "Taken");
        expect(actions.confirmRemove).not.toHaveBeenCalled();
        expect(lastSave(writer).after.name).toBe("Taken");
        expect(text(el, ".hoard-detail__title")).toBe("Taken");
    });

    it("replaces the shown notes with the file text unless the user typed (detail-view G5)", async () => {
        const read = openDetail(movie(), { notes: "from file" });
        await settle();
        expect(q<HTMLTextAreaElement>(read.el, ".hoard-detail__notes-input").value).toBe("from file");
        const typedFirst = openDetail(movie(), { notes: "from file" });
        typeNotes(typedFirst.el, "mine");
        await settle();
        expect(q<HTMLTextAreaElement>(typedFirst.el, ".hoard-detail__notes-input").value).toBe("mine");
    });

    it("shows To be released without a release date and still offers four statuses (detail-view G13)", () => {
        const { el } = openDetail(movie({ status: "To be released", releaseDate: "" }));
        expect(text(el, ".hoard-detail__status")).toBe("To be released");
        q(el, ".hoard-detail__status").click();
        expect(menuTitles()).toEqual(["Watching", "Plan to watch", "Completed", "Dropped"]);
    });
});

/** A cache the test fills; `emit` notifies like a cache write. */
function fakeSources(data?: SourceData) {
    const listeners = new Set<(key: string) => void>();
    const sources = {
        data: vi.fn((_e: WatchEntry) => data),
        onChange: vi.fn((cb: (key: string) => void) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
        }),
        refreshDue: vi.fn(),
        refresh: vi.fn(() => Promise.resolve<RefreshOutcome>("found")),
    } satisfies DetailSources;
    return { sources, listeners, emit: (key: string) => listeners.forEach((cb) => cb(key)) };
}

describe("DetailModal source data", () => {
    const withCast = (cast: string[]): SourceData => ({ ...emptySourceData(), cast, studio: ["Warner Bros."], ratings: [{ kind: "imdb", value: 8.7, votes: 0 }] });

    it("asks for what is due on open and stops listening on close", () => {
        const { sources, listeners } = fakeSources();
        const { modal } = openDetail(movie({ id: "Movie/Heat" }), { sources });
        expect(sources.refreshDue).toHaveBeenCalledWith("Movie/Heat");
        expect(listeners.size).toBe(1);
        modal.close();
        expect(listeners.size).toBe(0);
    });

    it("repaints rating and credits when the cache changes", () => {
        const data = withCast(["Al Pacino"]);
        const { sources, emit } = fakeSources(data);
        const { el } = openDetail(movie({ imdbId: "tt1" }), { sources });
        expect(text(el, ".hoard-detail__community .hoard-rating-badge")).toBe("IMDb8.7");
        data.cast = ["Al Pacino", "Robert De Niro"];
        data.ratings = [];
        emit("imdb:tt1");
        expect(text(el, ".hoard-detail__community .hoard-community__empty")).toBe("No community rating");
        expect(el.querySelectorAll(".hoard-detail__credits .hoard-credits__name")).toHaveLength(2);
    });

    it("ignores a cache change of another title", () => {
        const data = withCast(["Al Pacino"]);
        const { sources, emit } = fakeSources(data);
        const { el } = openDetail(movie({ imdbId: "tt1" }), { sources });
        const reads = sources.data.mock.calls.length;
        data.ratings = [];
        emit("imdb:tt2");
        expect(sources.data.mock.calls.length).toBe(reads);
        expect(text(el, ".hoard-detail__community .hoard-rating-badge")).toBe("IMDb8.7");
    });

    it("desktop: studio under the title, credits under the statistics, community beside the stars", () => {
        const { sources } = fakeSources(withCast(["Al Pacino"]));
        const { el } = openDetail(movie(), { sources });
        expect(text(el, ".hoard-detail__heading .hoard-detail__studio")).toBe("Warner Bros.");
        expect(el.querySelector(".hoard-detail__heading .hoard-detail__stats + .hoard-detail__credits")).not.toBeNull();
        expect(el.querySelector(".hoard-detail__rating-row .hoard-detail__rating + .hoard-detail__community")).not.toBeNull();
        expect(el.querySelector(".hoard-detail__badges .hoard-credits__refresh")).toBeNull();
    });

    it("phone: community and trailer beside the cover, studio row and credits refresh below", () => {
        const { sources } = fakeSources(withCast(["Al Pacino"]));
        const { el } = openDetail(movie(), { sources, phone: true });
        expect(el.querySelector(".hoard-detail__header-top .hoard-detail__community .hoard-trailer-btn--labeled")).not.toBeNull();
        expect(el.querySelector(".hoard-detail__studio")).toBeNull();
        expect(text(el, ".hoard-detail__credits .hoard-credits__label-text")).toBe("Studio");
        expect(el.querySelector(".hoard-detail__badges .hoard-credits__refresh")).not.toBeNull();
        expect(el.querySelector(".hoard-detail__rating-section")).toBeNull();
    });

    it("shows the categories in the badge row", () => {
        const { el } = openDetail(movie({ category: ["Noir", "Heist"] }));
        expect(Array.from(el.querySelectorAll(".hoard-detail__badges .hoard-detail__category"), (c) => c.textContent)).toEqual(["Noir", "Heist"]);
    });

    it("shows the platforms as pills in their colour", () => {
        const { el } = openDetail(movie({ platform: ["Netflix", "Blu-ray"] }));
        const pills = Array.from(el.querySelectorAll<HTMLElement>(".hoard-detail__badges .hoard-detail__platform"));
        expect(pills.map((p) => p.textContent)).toEqual(["Netflix", "Blu-ray"]);
        expect(cssVar(pills[0], "--hoard-pill-color")).toBe("#e50914");
    });

    it("hands \"+\" before director and cast to the add action", () => {
        const { el, actions } = openDetail(movie({ id: "Movie/Heat" }));
        el.querySelectorAll<HTMLButtonElement>(".hoard-credits__add")[0]?.click();
        expect(actions.addCredit).toHaveBeenCalledWith("Movie/Heat", "director", expect.any(Function));
    });

    it("removes a hand-added name through the normal save", async () => {
        const { el, writer } = openDetail(movie({ addedCast: ["Val Kilmer"] }));
        q(el, ".hoard-credits__remove").click();
        await settle();
        expect(lastSave(writer).after.addedCast).toEqual([]);
        expect(el.querySelector(".hoard-credits__remove")).toBeNull();
    });

    it("shows a cover the background fetch wrote into the note", () => {
        const { el, store } = openDetail(movie({ id: "Movie/Heat" }));
        expect(el.querySelector(".hoard-detail__cover-image")).toBeNull();
        const entry = store.map.get("Movie/Heat");
        if (entry) store.map.set("Movie/Heat", { ...entry, cover: "https://img.example/heat.jpg" });
        store.emit();
        expect(q<HTMLImageElement>(el, ".hoard-detail__cover-image").getAttribute("src")).toBe("https://img.example/heat.jpg");
    });
});

describe("DetailModal collection", () => {
    const matrix: TmdbCollection = {
        id: 2344,
        name: "The Matrix Collection",
        overview: "",
        posterUrl: "",
        parts: [
            { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
            { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "" },
        ],
    };
    const withKey = () => ({
        hasKey: () => true,
        find: () => Promise.resolve({ status: "found" as const, value: matrix }),
        open: vi.fn<(c: TmdbCollection, closeDetail: () => void) => void>(),
    });

    it("sits in the footer of a film, disabled without a TMDB key", () => {
        const { el } = openDetail(movie());
        const button = q<HTMLButtonElement>(el, ".hoard-detail__footer .hoard-collection-button");
        expect(button.getAttribute("aria-disabled")).toBe("true");
    });

    it("is not there on a series", async () => {
        const { el } = openDetail(dark(), { collections: withKey() });
        await settle();
        expect(el.querySelector(".hoard-collection-button")).toBeNull();
    });

    it("counts the missing parts, recounts when the library changes and opens the dialog", async () => {
        const collections = withKey();
        const { el, store, modal } = openDetail(movie({ id: "Movie/Matrix", name: "The Matrix", tmdbId: 603 }), { collections });
        await settle();
        expect(text(el, ".hoard-collection-button")).toBe("Collection · 1 missing");
        store.map.set("Movie/Reloaded", movie({ id: "Movie/Reloaded", name: "The Matrix Reloaded", tmdbId: 604 }));
        store.emit();
        expect(text(el, ".hoard-collection-button")).toBe("Collection");
        q(el, ".hoard-collection-button").click();
        expect(collections.open).toHaveBeenCalledWith(matrix, expect.any(Function));
        collections.open.mock.calls[0]?.[1]();
        expect(modal.containerEl.isConnected).toBe(false);
    });
});

describe("DetailModal favourite", () => {
    const heart = (el: HTMLElement): HTMLButtonElement => q<HTMLButtonElement>(el, ".hoard-detail__favorite");

    it("sits between Remove and Edit, muted and labelled while the entry is no favourite", () => {
        const { el } = openDetail(movie());
        const footer = q(el, ".hoard-detail__footer");
        const order = Array.from(footer.children, (c) => c.classList.contains("hoard-detail__favorite") ? "heart" : c.classList.contains("hoard-detail__footer-actions") ? "actions" : "remove");
        expect(order).toEqual(["remove", "heart", "actions"]);
        expect(heart(el).classList.contains("is-active")).toBe(false);
        expect(heart(el).getAttribute("aria-label")).toBe("Add to favorites");
        expect(heart(el).getAttribute("data-icon")).toBe("heart");
    });

    it("toggles from the footer without a second write while one runs, and keeps Date Modified", async () => {
        const { el, writer, store } = openDetail(movie({ id: "Movie/Heat" }));
        heart(el).click();
        heart(el).click();
        await settle();
        expect(writer.saveQuiet).toHaveBeenCalledTimes(1);
        expect(writer.save).not.toHaveBeenCalled();
        expect(store.map.get("Movie/Heat")?.favorite).toBe(true);
        expect(heart(el).classList.contains("is-active")).toBe(true);
        expect(heart(el).getAttribute("aria-label")).toBe("Remove from favorites");
        heart(el).click();
        await settle();
        expect(writer.saveQuiet).toHaveBeenCalledTimes(2);
        expect(heart(el).classList.contains("is-active")).toBe(false);
    });

    it("shows a notice when the favourite could not be saved, and allows a new try", async () => {
        const { el, writer } = openDetail(movie({ id: "Movie/Heat" }));
        writer.saveQuiet.mockReturnValueOnce(Promise.resolve({ id: "Movie/Heat", ok: false }));
        heart(el).click();
        await settle();
        expect(Notice.shown).toEqual(["Could not save the favorite."]);
        expect(heart(el).classList.contains("is-active")).toBe(false);
        heart(el).click();
        await settle();
        expect(writer.saveQuiet).toHaveBeenCalledTimes(2);
    });
});

describe("DetailModal credit click", () => {
    it("closes the view and hands the clicked name to the tab search", () => {
        const sources: DetailSources = { ...NO_SOURCES, data: () => ({ ...emptySourceData(), director: ["Michael Mann"], cast: ["Al Pacino"], studio: ["Warner"] }) };
        const { el, actions, modal } = openDetail(movie(), { sources });
        const names = Array.from(el.querySelectorAll<HTMLElement>(".hoard-credits__name-text"));
        names.find((n) => n.textContent === "Michael Mann")?.click();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(actions.searchCredit).toHaveBeenCalledWith("director", "Michael Mann");
    });
});

describe("DetailModal history", () => {
    const LINE = { at: "2026-05-03 09:30", action: "status", detail: "Watching → Completed" } as const;

    it("shows the history lines with translated statuses", () => {
        const { el } = openDetail({ ...series([{ episodes: 3, watched: [] }]), history: [LINE] });
        expect(el.querySelector(".hoard-detail__history")?.classList.contains("is-empty")).toBe(false);
        expect(el.querySelectorAll(".hoard-detail__history-row")).toHaveLength(1);
        expect(text(el, ".hoard-detail__history-row")).toContain("Watching → Completed");
    });

    it("shows no section without history", () => {
        const { el } = openDetail(series([{ episodes: 3, watched: [] }]));
        expect(q(el, ".hoard-detail__history").classList.contains("is-empty")).toBe(true);
        expect(el.querySelectorAll(".hoard-detail__history-row")).toHaveLength(0);
    });

    it("shows a line that appears when the entry changes elsewhere", () => {
        const base = series([{ episodes: 3, watched: [] }]);
        const { el, store } = openDetail(base);
        store.map.set(base.id, { ...base, history: [{ at: "2026-05-04 08:00", action: "watched", detail: "S1: 1" }] });
        store.emit();
        expect(text(el, ".hoard-detail__history-row")).toContain("S1: 1");
    });
});

describe("DetailModal missing data", () => {
    const iconText = (el: HTMLElement): string => el.querySelector(".hoard-detail__title-slot")?.textContent ?? "";

    it("shows the gaps of this entry only, in the title slot", () => {
        const g = fakeGaps({ "Series/Dark": { fillable: 2, elsewhere: 1 }, other: { fillable: 9, elsewhere: 9 } });
        const { el } = openDetail(dark(), { gaps: g.gaps });
        const slot = q(el, ".hoard-detail__title-slot");
        expect(slot.querySelector(".hoard-missing-icons__btn--fillable")?.textContent).toContain("2");
        expect(slot.querySelector(".hoard-missing-icons__btn--elsewhere")?.textContent).toContain("1");
        expect(iconText(el)).not.toContain("9");
    });

    it("hides the warning once a cache change fills the gap", () => {
        const g = fakeGaps({ "Series/Dark": { fillable: 1, elsewhere: 0 } });
        const { el } = openDetail(dark(), { gaps: g.gaps });
        const warn = q<HTMLElement>(el, ".hoard-missing-icons__btn--fillable");
        expect(warn.hidden).toBe(false);
        g.set("Series/Dark", { fillable: 0, elsewhere: 0 });
        expect(warn.hidden).toBe(true);
        expect(q(el, ".hoard-missing-icons").hidden).toBe(true);
    });

    it("opens the dialog of this entry on a click", () => {
        const g = fakeGaps({ "Series/Dark": { fillable: 1, elsewhere: 0 } });
        const { el } = openDetail(dark(), { gaps: g.gaps });
        q(el, ".hoard-missing-icons__btn--fillable").click();
        expect(g.open).toHaveBeenCalledWith("Series/Dark");
    });

    it("shows no icons without gaps and stops listening when closed", () => {
        expect(openDetail(dark()).el.querySelector(".hoard-missing-icons")).toBeNull();
        const g = fakeGaps({ "Series/Dark": { fillable: 1, elsewhere: 0 } });
        const { modal } = openDetail(dark(), { gaps: g.gaps });
        expect(g.listeners.size).toBe(1);
        modal.close();
        expect(g.listeners.size).toBe(0);
    });
});

describe("DetailModal outside edits (#52)", () => {
    /** Replaces the stored entry with a changed copy and notifies like the reader. */
    function editOutside(store: { map: Map<string, WatchEntry>; emit(): void }, id: string, change: Partial<WatchEntry>): void {
        const current = store.map.get(id);
        if (!current) throw new Error(`no entry ${id}`);
        store.map.set(id, { ...current, ...change });
        store.emit();
    }

    it("shows a favourite set in the note, and a click then removes it", async () => {
        const { el, store, writer } = openDetail(movie());
        editOutside(store, "Movie/Heat", { favorite: true });
        const heart = q<HTMLButtonElement>(el, ".hoard-detail__favorite");
        expect(heart.classList.contains("is-active")).toBe(true);
        heart.click();
        await settle();
        expect(writer.saveQuiet.mock.calls.at(-1)?.[1].favorite).toBe(false);
        expect(heart.classList.contains("is-active")).toBe(false);
    });

    it("follows rating, status, priority and title changed in the note", () => {
        const { el, store } = openDetail(movie());
        editOutside(store, "Movie/Heat", { rating: 3, status: "Watching", priority: "High", name: "Heat (1995)" });
        expect(text(el, ".hoard-star-rating__label")).toBe("Good");
        expect(text(el, ".hoard-detail__status")).toBe("Watching");
        expect(text(el, ".hoard-detail__priority")).toBe("High");
        expect(text(el, ".hoard-detail__title")).toBe("Heat (1995)");
        expect(text(el, ".hoard-detail__cover-placeholder")).toBe("H");
    });

    it("follows a start date changed in the note", () => {
        const { el, store } = openDetail(movie());
        editOutside(store, "Movie/Heat", { dateStarted: "2026-03-05" });
        expect(dateInput(el, 0).value).toBe("05/03/2026");
    });

    it("keeps an open title draft when the note changes", () => {
        const { el, store, writer } = openDetail(movie());
        q(el, ".hoard-detail__title").click();
        const input = q<HTMLInputElement>(el, ".hoard-detail__title-input");
        input.value = "Draft";
        editOutside(store, "Movie/Heat", { rating: 4 });
        expect(el.querySelector(".hoard-detail__title-input")).toBe(input);
        expect(input.value).toBe("Draft");
        expect(writer.save).not.toHaveBeenCalled();
        expect(text(el, ".hoard-star-rating__label")).toBe("Great");
    });

    it("does not write back an unchanged draft over a title changed in the note", async () => {
        const { el, store, writer } = openDetail(movie());
        q(el, ".hoard-detail__title").click();
        editOutside(store, "Movie/Heat", { name: "Heat (1995)" });
        q<HTMLInputElement>(el, ".hoard-detail__title-input").dispatchEvent(new Event("blur"));
        await settle();
        expect(writer.save).not.toHaveBeenCalled();
        expect(text(el, ".hoard-detail__title")).toBe("Heat (1995)");
    });

    it("shows the title changed in the note once a draft is dropped with Escape", async () => {
        const { el, store, writer } = openDetail(movie());
        q(el, ".hoard-detail__title").click();
        editOutside(store, "Movie/Heat", { name: "Heat (1995)" });
        q(el, ".hoard-detail__title-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        await settle();
        expect(writer.save).not.toHaveBeenCalled();
        expect(text(el, ".hoard-detail__title")).toBe("Heat (1995)");
    });

    it("follows platforms, categories, link and finish date changed in the note", () => {
        const { el, store } = openDetail(movie());
        editOutside(store, "Movie/Heat", { platform: ["Netflix"], category: ["Noir"], url: "https://example.com/heat", dateFinished: "2026-04-01" });
        expect(text(el, ".hoard-detail__badges .hoard-detail__platform")).toBe("Netflix");
        expect(text(el, ".hoard-detail__badges .hoard-detail__category")).toBe("Noir");
        expect(q(el, ".hoard-detail__link").getAttribute("href")).toBe("https://example.com/heat");
        expect(dateInput(el, 1).value).toBe("01/04/2026");
    });

    it("phone: follows the note and keeps one credits refresh in the badge row", () => {
        const { el, store } = openDetail(movie(), { phone: true });
        editOutside(store, "Movie/Heat", { rating: 3, status: "Watching" });
        expect(text(el, ".hoard-star-rating__label")).toBe("Good");
        expect(text(el, ".hoard-detail__status")).toBe("Watching");
        expect(el.querySelectorAll(".hoard-detail__badges .hoard-credits__refresh")).toHaveLength(1);
    });

    it("repaints nothing when the entry itself did not change", () => {
        const { el, store } = openDetail(movie());
        const title = q(el, ".hoard-detail__title");
        const status = q(el, ".hoard-detail__status");
        store.emit();
        expect(el.querySelector(".hoard-detail__title")).toBe(title);
        expect(el.querySelector(".hoard-detail__status")).toBe(status);
    });

    it("keeps the cover while address and name stay the same", () => {
        const { el, store } = openDetail(movie({ cover: "https://img.example/heat.jpg" }));
        const img = q(el, ".hoard-detail__cover-image");
        editOutside(store, "Movie/Heat", { rating: 2 });
        expect(el.querySelector(".hoard-detail__cover-image")).toBe(img);
    });
});
