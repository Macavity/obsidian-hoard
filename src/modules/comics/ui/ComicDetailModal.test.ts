import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import type { DetailGaps, GapCounts } from "../../../design-system/GapIcons";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import type { ComicsRead } from "../services/comicsReader";
import { type ComicDetailActions, ComicDetailModal, type ComicDetailSettings, type ComicDetailWrite } from "./ComicDetailModal";

const SETTINGS: ComicDetailSettings = {
    comicStatusColors: { "Reading": "#s1", "Plan to read": "#s2", "Completed": "#s3", "To be released": "#s4", "Dropped": "#s5" },
    typeColors: { Movie: "#1", Series: "#2", Anime: "#3", Comics: "#7F77DD", Books: "#b" },
    ratingTiers: [
        { label: "Poor", color: "#r1" },
        { label: "Fair", color: "#r2" },
        { label: "Good", color: "#r3" },
        { label: "Great", color: "#r4" },
        { label: "Masterpiece", color: "#r5" },
    ],
    halfStarRatings: false,
    readPlatforms: [{ name: "Tapas", color: "#abc" }],
    dateFormat: "european",
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: true,
};

/** The reader's entries; `replace` and `drop` notify like a change in the vault. */
class Store implements ComicsRead {
    private readonly map = new Map<string, ComicEntry>();
    private readonly listeners = new Set<() => void>();
    list(): readonly ComicEntry[] {
        return [...this.map.values()];
    }
    get(id: string): ComicEntry | undefined {
        return this.map.get(id);
    }
    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
    put(entry: ComicEntry): void {
        this.map.set(entry.id, entry);
    }
    replace(entry: ComicEntry): void {
        this.put(entry);
        for (const cb of this.listeners) cb();
    }
    drop(id: string): void {
        this.map.delete(id);
        for (const cb of this.listeners) cb();
    }
}

/** A writer that applies saves to the store. */
function fakeWriter(store: Store, notes: Map<string, string>) {
    return {
        save: vi.fn((before: ComicEntry, after: ComicEntry) => {
            store.put(after);
            return Promise.resolve({ id: before.id, ok: true });
        }),
        queueSave: vi.fn((_before: ComicEntry, _after: ComicEntry): void => undefined),
        flush: vi.fn(() => Promise.resolve()),
        setNotes: vi.fn((id: string, text: string) => {
            notes.set(id, text);
            return Promise.resolve();
        }),
        readNotes: vi.fn((id: string) => Promise.resolve(notes.get(id) ?? "")),
    } satisfies ComicDetailWrite;
}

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

const modals: ComicDetailModal[] = [];

interface Options {
    phone?: boolean;
    notes?: string;
    withEdit?: boolean;
    noteExists?: boolean;
    confirm?: boolean;
    settings?: Partial<ComicDetailSettings>;
    gaps?: DetailGaps;
}

function openDetail(entry: ComicEntry, opts: Options = {}) {
    const store = new Store();
    store.put(entry);
    const notes = new Map([[entry.id, opts.notes ?? ""]]);
    const writer = fakeWriter(store, notes);
    const remove = vi.fn((id: string) => {
        store.drop(id);
        return Promise.resolve();
    });
    const actions = {
        ...(opts.withEdit ? { openEdit: vi.fn() } : {}),
        openNote: vi.fn(() => opts.noteExists ?? true),
        toggleFavorite: vi.fn(),
        confirmRemove: vi.fn(() => Promise.resolve(opts.confirm ?? true)),
        remove,
        authorOf: (e: ComicEntry) => e.author,
        ...(opts.gaps ? { gaps: opts.gaps } : {}),
    } satisfies ComicDetailActions;
    const settings = { ...SETTINGS, ...opts.settings };
    const modal = new ComicDetailModal({} as App, entry.id, store, writer, { get: () => settings }, actions, () => opts.phone ?? false);
    modals.push(modal);
    modal.open();
    return { modal, store, writer, actions, remove, notes, el: modal.contentEl };
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const q = <T extends HTMLElement = HTMLElement>(el: HTMLElement, sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`missing ${sel}`);
    return found;
};
const all = <T extends HTMLElement = HTMLElement>(el: HTMLElement, sel: string): T[] => Array.from(el.querySelectorAll<T>(sel));
const click = (el: HTMLElement, sel: string): void => q(el, sel).click();
const fieldValue = (el: HTMLElement, sel: string): string => q<HTMLInputElement>(el, sel).value;

/** Types into a field and commits it like leaving the field. */
function type(el: HTMLElement, sel: string, value: string): void {
    const input = q<HTMLInputElement>(el, sel);
    input.value = value;
    input.dispatchEvent(new Event("change"));
}

const lastQueued = (writer: ReturnType<typeof fakeWriter>): { before: ComicEntry; after: ComicEntry } => {
    const call = writer.queueSave.mock.calls.at(-1);
    if (!call) throw new Error("nothing queued");
    return { before: call[0], after: call[1] };
};
const lastSave = (writer: ReturnType<typeof fakeWriter>): ComicEntry => {
    const call = writer.save.mock.calls.at(-1);
    if (!call) throw new Error("nothing saved");
    return call[1];
};

const volumes = (...parts: Array<Partial<ComicEntry["volumes"][number]>>): ComicEntry["volumes"] =>
    parts.map((p, i) => ({ name: `Volume ${i + 1}`, read: false, releaseDate: "", ...p }));

async function enterDate(el: HTMLElement, index: number, value: string): Promise<void> {
    const input = all<HTMLInputElement>(el, ".hoard-detail__date input")[index];
    if (!input) throw new Error("no date field");
    input.value = value;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await settle();
}

afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    document.body.empty();
    Menu.lastShown = null;
    Notice.shown.length = 0;
});

describe("ComicDetailModal chapters", () => {
    it("+1 queues a save through the rules", () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 2, totalChapters: 3, status: "Reading" }));
        click(el, "[data-action='chapter-plus']");
        expect(writer.queueSave).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ chaptersRead: 3, status: "Completed" }));
    });

    it("−1 takes a chapter back and never goes below 0", () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 1 }));
        click(el, "[data-action='chapter-minus']");
        expect(lastQueued(writer).after.chaptersRead).toBe(0);
        click(el, "[data-action='chapter-minus']");
        expect(lastQueued(writer).after.chaptersRead).toBe(0);
        expect(fieldValue(el, "[data-field='chapters-read']")).toBe("0");
    });

    it("builds on the queued state while the reader has not changed", () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 2 }));
        click(el, "[data-action='chapter-plus']");
        click(el, "[data-action='chapter-plus']");
        expect(lastQueued(writer).after.chaptersRead).toBe(4);
        expect(lastQueued(writer).before.chaptersRead).toBe(2);
        expect(fieldValue(el, "[data-field='chapters-read']")).toBe("4");
    });

    it("sets the chapters read from the number field and takes back text that is no number", () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 2 }));
        type(el, "[data-field='chapters-read']", "40");
        expect(lastQueued(writer).after.chaptersRead).toBe(40);
        writer.queueSave.mockClear();
        type(el, "[data-field='chapters-read']", "lots");
        expect(writer.queueSave).not.toHaveBeenCalled();
        expect(fieldValue(el, "[data-field='chapters-read']")).toBe("40");
        type(el, "[data-field='chapters-read']", "");
        expect(writer.queueSave).not.toHaveBeenCalled();
        expect(fieldValue(el, "[data-field='chapters-read']")).toBe("40");
    });

    it("edits the total in a plain field; empty means unknown", () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 2, totalChapters: 0 }));
        expect(fieldValue(el, "[data-field='total-chapters']")).toBe("");
        type(el, "[data-field='total-chapters']", "120");
        expect(writer.queueSave).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ totalChapters: 120 }));
        type(el, "[data-field='total-chapters']", "");
        expect(lastQueued(writer).after.totalChapters).toBe(0);
    });

    it("shows the progress as the card does, with a bar once the total is known", () => {
        const { el } = openDetail(fakeComic({ chaptersRead: 3, totalChapters: 12 }));
        expect(q(el, ".hoard-detail__stat-line").textContent).toBe("Ch. 3/12 · 25%");
        expect(el.querySelector(".hoard-detail__bar")).not.toBeNull();
        const unknown = openDetail(fakeComic({ id: "Comics/B", chaptersRead: 3 }));
        expect(q(unknown.el, ".hoard-detail__stat-line").textContent).toBe("Ch. 3");
        expect(unknown.el.querySelector(".hoard-detail__bar")).toBeNull();
    });

    it("re-renders when the note changes underneath", () => {
        const { el, store } = openDetail(fakeComic({ id: "Comics/A", chaptersRead: 2 }));
        store.replace(fakeComic({ id: "Comics/A", chaptersRead: 9 }));
        expect(fieldValue(el, "[data-field='chapters-read']")).toBe("9");
    });
});

describe("ComicDetailModal volumes", () => {
    const two = (): ComicEntry => fakeComic({ volumes: volumes({}, { releaseDate: "2999-03-01" }) });

    it("shows a volume grid in volume mode and no chapter counter", () => {
        const { el } = openDetail(two());
        expect(el.querySelector("[data-action='chapter-plus']")).toBeNull();
        const cells = all<HTMLButtonElement>(el, ".hoard-volume-grid__cell");
        expect(cells.map((c) => c.disabled)).toEqual([false, true]);
        expect(cells[1]?.classList.contains("is-upcoming")).toBe(true);
    });

    it("ticks a volume through the rules and shows the tick", () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({}, {}), status: "Reading" }));
        all(el, ".hoard-volume-grid__cell")[0]?.click();
        expect(lastQueued(writer).after.volumes.map((v) => v.read)).toEqual([true, false]);
        expect(all(el, ".hoard-volume-grid__cell")[0]?.textContent).toBe("✓");
        all(el, ".hoard-volume-grid__cell")[1]?.click();
        expect(lastQueued(writer).after).toMatchObject({ status: "Completed" });
    });

    it("marks every released volume read with All and takes them all back with None", () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({}, { releaseDate: "2999-01-01" }, {}) }));
        click(el, "[data-action='volumes-all']");
        expect(lastQueued(writer).after.volumes.map((v) => v.read)).toEqual([true, false, true]);
        click(el, "[data-action='volumes-none']");
        expect(lastQueued(writer).after.volumes.map((v) => v.read)).toEqual([false, false, false]);
    });

    it("adds a volume and shows its cell", () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({ read: true }) }));
        click(el, "[data-action='volume-add']");
        expect(lastQueued(writer).after.volumes.map((v) => v.name)).toEqual(["Volume 1", "Volume 2"]);
        expect(all(el, ".hoard-volume-grid__cell")).toHaveLength(2);
        expect(all(el, "[data-field='volume-name']")).toHaveLength(2);
    });

    it("removes a volume and shows the chapter counter once the last one is gone", () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({}, {}) }));
        all(el, "[data-action='volume-remove']")[0]?.click();
        expect(lastQueued(writer).after.volumes.map((v) => v.name)).toEqual(["Volume 2"]);
        expect(all(el, ".hoard-volume-grid__cell")).toHaveLength(1);
        click(el, "[data-action='volume-remove']");
        expect(lastQueued(writer).after.volumes).toEqual([]);
        expect(el.querySelector(".hoard-volume-grid__cell")).toBeNull();
        expect(el.querySelector("[data-action='chapter-plus']")).not.toBeNull();
    });

    it("renames a volume and keeps the old name for an empty one", () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({}) }));
        type(el, "[data-field='volume-name']", "Omnibus");
        expect(lastQueued(writer).after.volumes[0]?.name).toBe("Omnibus");
        writer.queueSave.mockClear();
        type(el, "[data-field='volume-name']", "  ");
        expect(writer.queueSave).not.toHaveBeenCalled();
        expect(fieldValue(el, "[data-field='volume-name']")).toBe("Omnibus");
    });

    it("sets the release date of a volume, which then cannot be ticked", async () => {
        const { el, writer } = openDetail(fakeComic({ volumes: volumes({}) }));
        const input = q<HTMLInputElement>(el, ".hoard-volume-grid__row input:not([data-field])");
        input.value = "2999-01-01";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await settle();
        expect(lastQueued(writer).after.volumes[0]?.releaseDate).toBe("2999-01-01");
        expect(q<HTMLButtonElement>(el, ".hoard-volume-grid__cell").disabled).toBe(true);
    });
});

describe("ComicDetailModal header and fields", () => {
    it("shows cover placeholder, title, authors, status, categories and link", () => {
        const { el } = openDetail(fakeComic({ name: "Berserk", author: ["Miura", "Studio Gaga"], status: "Reading", category: ["Dark fantasy"], platform: ["Tapas"], url: "https://example.com/b" }));
        expect(q(el, ".hoard-detail__cover-placeholder").textContent).toBe("B");
        expect(q(el, ".hoard-detail__title").textContent).toBe("Berserk");
        expect(q(el, ".hoard-detail__author").textContent).toBe("by Miura, Studio Gaga");
        expect(q(el, ".hoard-detail__status").textContent).toBe("Reading");
        expect(q(el, ".hoard-detail__category").textContent).toBe("Dark fantasy");
        const pill = q(el, ".hoard-detail__platform");
        expect(pill.textContent).toBe("Tapas");
        expect(pill.getAttribute("style")).toContain("#abc");
        expect(q(el, ".hoard-detail__link").getAttribute("href")).toBe("https://example.com/b");
    });

    it("shows the cover image from a web address", () => {
        const { el } = openDetail(fakeComic({ cover: "https://example.com/c.jpg" }));
        expect(q(el, ".hoard-detail__cover-image").getAttribute("src")).toBe("https://example.com/c.jpg");
    });

    it("offers every status but To be released, which shows as set", async () => {
        const { el, writer } = openDetail(fakeComic({ status: "To be released" }));
        expect(q(el, ".hoard-detail__status").textContent).toBe("To be released");
        q(el, ".hoard-detail__status").click();
        expect(Menu.lastShown?.items.map((i) => i.title)).toEqual(["Reading", "Plan to read", "Completed", "Dropped"]);
        Menu.lastShown?.items.find((i) => i.title === "Dropped")?.trigger();
        await settle();
        expect(lastSave(writer).status).toBe("Dropped");
    });

    it("sets a status by hand without touching the progress", async () => {
        const { el, writer } = openDetail(fakeComic({ chaptersRead: 2, totalChapters: 9, status: "Reading" }));
        q(el, ".hoard-detail__status").click();
        Menu.lastShown?.items.find((i) => i.title === "Completed")?.trigger();
        await settle();
        expect(lastSave(writer)).toMatchObject({ status: "Completed", chaptersRead: 2 });
    });

    it("saves a rating at once", async () => {
        const { el, writer } = openDetail(fakeComic());
        all(el, ".hoard-star-rating__star")[3]?.click();
        await settle();
        expect(lastSave(writer).rating).toBe(4);
    });

    it("saves a typed start date as ISO", async () => {
        const { el, writer } = openDetail(fakeComic());
        await enterDate(el, 0, "5.3.2026");
        expect(lastSave(writer).dateStarted).toBe("2026-03-05");
    });

    it("labels the second date Finished", () => {
        const { el } = openDetail(fakeComic());
        expect(all(el, ".hoard-detail__date .hoard-detail__label").map((l) => l.textContent)).toEqual(["Started", "Finished", "Release date"]);
    });

    it("sets To be released once when a future release date is entered", async () => {
        const { el, writer } = openDetail(fakeComic({ status: "Reading" }));
        await enterDate(el, 2, "2999-01-01");
        expect(lastSave(writer)).toMatchObject({ releaseDate: "2999-01-01", status: "To be released" });
        await enterDate(el, 2, "");
        expect(lastSave(writer)).toMatchObject({ releaseDate: "", status: "To be released" });
    });

    it("loads the notes of the note and saves a change when the field is left", async () => {
        const { el, writer } = openDetail(fakeComic(), { notes: "first" });
        await settle();
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        expect(field.value).toBe("first");
        field.value = "second";
        field.dispatchEvent(new Event("input"));
        field.dispatchEvent(new Event("blur"));
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Comics/Solo Leveling", "second");
    });

    it("uses the phone layout classes", () => {
        const { el } = openDetail(fakeComic(), { phone: true });
        expect(el.classList.contains("hoard-detail--phone")).toBe(true);
        expect(el.querySelector(".hoard-detail__header-top .hoard-detail__rating")).not.toBeNull();
    });
});

describe("ComicDetailModal footer and actions", () => {
    it("has no Edit button without openEdit and closes before calling it when given", () => {
        expect(openDetail(fakeComic()).el.querySelector(".hoard-detail__footer .mod-cta")).toBeNull();
        const { el, actions, modal } = openDetail(fakeComic(), { withEdit: true });
        click(el, ".hoard-detail__footer .mod-cta");
        expect(actions.openEdit).toHaveBeenCalledWith("Comics/Solo Leveling");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("opens the note and closes, or stays open with a notice when it is gone", () => {
        const first = openDetail(fakeComic());
        click(first.el, ".hoard-detail__open-note");
        expect(first.actions.openNote).toHaveBeenCalledWith("Comics/Solo Leveling");
        expect(first.modal.containerEl.isConnected).toBe(false);
        const gone = openDetail(fakeComic({ id: "Comics/B" }), { noteExists: false });
        click(gone.el, ".hoard-detail__open-note");
        expect(gone.modal.containerEl.isConnected).toBe(true);
        expect(Notice.shown).toEqual(["The note of this entry no longer exists."]);
    });

    it("hands the favourite to the action and shows it once the reader reports it", () => {
        const { el, actions, store } = openDetail(fakeComic());
        click(el, ".hoard-detail__favorite");
        expect(actions.toggleFavorite).toHaveBeenCalledWith("Comics/Solo Leveling");
        expect(q(el, ".hoard-detail__favorite").classList.contains("is-active")).toBe(false);
        store.replace(fakeComic({ favorite: true }));
        expect(q(el, ".hoard-detail__favorite").classList.contains("is-active")).toBe(true);
    });

    it("removes the note after the question and closes", async () => {
        const { el, remove, modal, actions } = openDetail(fakeComic({ name: "Solo" }));
        click(el, ".hoard-detail__footer .mod-warning");
        await settle();
        await settle();
        expect(actions.confirmRemove).toHaveBeenCalledWith("Solo");
        expect(remove).toHaveBeenCalledWith("Comics/Solo Leveling");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("keeps note and view when the question is cancelled", async () => {
        const { el, remove, modal } = openDetail(fakeComic(), { confirm: false });
        click(el, ".hoard-detail__footer .mod-warning");
        await settle();
        expect(remove).not.toHaveBeenCalled();
        expect(modal.containerEl.isConnected).toBe(true);
    });

    it("closes when the entry is gone", () => {
        const { modal, store } = openDetail(fakeComic({ id: "Comics/A" }));
        expect(modal.containerEl.isConnected).toBe(true);
        store.drop("Comics/A");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("closes at once for an id the reader does not know", () => {
        const modal = new ComicDetailModal({} as App, "Comics/None", new Store(), fakeWriter(new Store(), new Map()), { get: () => SETTINGS }, { openNote: () => true, toggleFavorite: vi.fn(), confirmRemove: vi.fn(), remove: vi.fn(), authorOf: () => [] }, () => false);
        modals.push(modal);
        modal.open();
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("flushes queued progress when it closes and saves the notes field", async () => {
        const { el, writer, modal } = openDetail(fakeComic());
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        field.value = "typed";
        field.dispatchEvent(new Event("input"));
        modal.close();
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Comics/Solo Leveling", "typed");
        expect(writer.flush).toHaveBeenCalled();
    });
});

describe("ComicDetailModal sources slot", () => {
    it("draws a given sources section and destroys it on close", () => {
        const destroy = vi.fn();
        const render = vi.fn((host: HTMLElement) => {
            host.createDiv({ cls: "x-sources" });
            return { refresh: vi.fn(), destroy };
        });
        const store = new Store();
        const entry = fakeComic();
        store.put(entry);
        const modal = new ComicDetailModal({} as App, entry.id, store, fakeWriter(store, new Map()), { get: () => SETTINGS }, { openNote: () => true, toggleFavorite: vi.fn(), confirmRemove: vi.fn(), remove: vi.fn(), authorOf: () => [], sources: { render } }, () => false);
        modal.open();
        expect(modal.contentEl.querySelector(".x-sources")).not.toBeNull();
        modal.close();
        expect(destroy).toHaveBeenCalled();
    });
});

describe("ComicDetailModal source data", () => {
    it("redraws the sources section and the authors when the source data changes, and stops listening on close", () => {
        const refresh = vi.fn((_id: string) => undefined);
        let changed = (): void => undefined;
        const off = vi.fn();
        const onSourcesChange = vi.fn((cb: () => void) => {
            changed = cb;
            return off;
        });
        const store = new Store();
        const entry = fakeComic();
        store.put(entry);
        let authors = ["Note"];
        const sources = { render: (_host: HTMLElement, current: () => ComicEntry) => ({ refresh: () => void refresh(current().id), destroy: vi.fn() }) };
        let publisher = "";
        const actions = { openNote: () => true, toggleFavorite: vi.fn(), confirmRemove: vi.fn(), remove: vi.fn(), authorOf: () => authors, publisherOf: () => publisher, sources, onSourcesChange };
        const modal = new ComicDetailModal({} as App, entry.id, store, fakeWriter(store, new Map()), { get: () => SETTINGS }, actions, () => false);
        modal.open();
        expect(modal.contentEl.querySelector("[data-field='publisher']")).toBeNull();
        authors = ["Cached"];
        publisher = "Shueisha";
        changed();
        expect(modal.contentEl.querySelector("[data-field='publisher']")?.textContent).toContain("Shueisha");
        expect(refresh).toHaveBeenCalledWith(entry.id);
        expect(modal.contentEl.textContent).toContain("Cached");
        modal.close();
        expect(off).toHaveBeenCalled();
    });
});

describe("ComicDetailModal history", () => {
    const LINE = { at: "2026-05-03 09:30", action: "status", detail: "Reading → Completed" } as const;

    it("shows the history lines", () => {
        const { el } = openDetail(fakeComic({ history: [LINE] }));
        expect(q(el, ".hoard-detail__history").classList.contains("is-empty")).toBe(false);
        expect(q(el, ".hoard-detail__history-row").textContent).toContain("Reading → Completed");
    });

    it("shows no section without history", () => {
        const { el } = openDetail(fakeComic());
        expect(q(el, ".hoard-detail__history").classList.contains("is-empty")).toBe(true);
        expect(all(el, ".hoard-detail__history-row")).toHaveLength(0);
    });

    it("shows a line that appears when the note changes underneath", () => {
        const { el, store } = openDetail(fakeComic({ id: "Comics/A" }));
        store.replace(fakeComic({ id: "Comics/A", history: [{ at: "2026-05-04 08:00", action: "read", detail: "Ch: 12-15" }] }));
        expect(q(el, ".hoard-detail__history-row").textContent).toContain("Ch: 12-15");
    });
});

describe("ComicDetailModal missing data", () => {
    const iconText = (el: HTMLElement): string => el.querySelector(".hoard-detail__title-slot")?.textContent ?? "";

    it("shows the gaps of this entry only, in the title slot", () => {
        const g = fakeGaps({ "Comics/Solo Leveling": { fillable: 2, elsewhere: 1 }, other: { fillable: 9, elsewhere: 9 } });
        const { el } = openDetail(fakeComic(), { gaps: g.gaps });
        const slot = q(el, ".hoard-detail__title-slot");
        expect(slot.querySelector(".hoard-missing-icons__btn--fillable")?.textContent).toContain("2");
        expect(slot.querySelector(".hoard-missing-icons__btn--elsewhere")?.textContent).toContain("1");
        expect(iconText(el)).not.toContain("9");
    });

    it("hides the warning once a cache change fills the gap", () => {
        const g = fakeGaps({ "Comics/Solo Leveling": { fillable: 1, elsewhere: 0 } });
        const { el } = openDetail(fakeComic(), { gaps: g.gaps });
        const warn = q<HTMLElement>(el, ".hoard-missing-icons__btn--fillable");
        expect(warn.hidden).toBe(false);
        g.set("Comics/Solo Leveling", { fillable: 0, elsewhere: 0 });
        expect(warn.hidden).toBe(true);
        expect(q(el, ".hoard-missing-icons").hidden).toBe(true);
    });

    it("opens the dialog of this entry on a click", () => {
        const g = fakeGaps({ "Comics/Solo Leveling": { fillable: 1, elsewhere: 0 } });
        const { el } = openDetail(fakeComic(), { gaps: g.gaps });
        q(el, ".hoard-missing-icons__btn--fillable").click();
        expect(g.open).toHaveBeenCalledWith("Comics/Solo Leveling");
    });

    it("shows no icons without gaps and stops listening when closed", () => {
        expect(openDetail(fakeComic()).el.querySelector(".hoard-missing-icons")).toBeNull();
        const g = fakeGaps({ "Comics/Solo Leveling": { fillable: 1, elsewhere: 0 } });
        const { modal } = openDetail(fakeComic(), { gaps: g.gaps });
        expect(g.listeners.size).toBe(1);
        modal.close();
        expect(g.listeners.size).toBe(0);
    });
});

describe("ComicDetailModal totals lock", () => {
    const NOTICE = "Volumes kept as they are – sources no longer change them.";
    const lockBtn = (el: HTMLElement): HTMLElement => q(el, ".hoard-lock-toggle");

    /** The writer's queue lands on flush, as the real one does; `fail` drops it like a note that could not be written. */
    const landOnFlush = (d: ReturnType<typeof openDetail>, fail = false): void => {
        d.writer.flush.mockImplementation(() => {
            const call = d.writer.queueSave.mock.calls.at(-1);
            if (call && !fail) d.store.put(call[1]);
            return Promise.resolve();
        });
    };

    it("removing a volume locks the totals at once and says so after the write landed", async () => {
        Notice.shown.length = 0;
        const d = openDetail(fakeComic({ volumes: volumes({}, {}) }));
        landOnFlush(d);
        all(d.el, "[data-action='volume-remove']")[0]?.click();
        expect(lastQueued(d.writer).after.totalsLocked).toBe(true);
        expect(lockBtn(d.el).getAttribute("aria-pressed")).toBe("true");
        expect(Notice.shown).not.toContain(NOTICE);
        await settle();
        expect(Notice.shown).toContain(NOTICE);
    });

    it("says nothing when the write did not land", async () => {
        Notice.shown.length = 0;
        const d = openDetail(fakeComic({ volumes: volumes({}, {}) }));
        landOnFlush(d, true);
        all(d.el, "[data-action='volume-remove']")[0]?.click();
        await settle();
        expect(Notice.shown).not.toContain(NOTICE);
    });

    it("a second quick removal applies to the list shown and says nothing twice", async () => {
        Notice.shown.length = 0;
        const d = openDetail(fakeComic({ volumes: volumes({}, {}, {}, {}) }));
        landOnFlush(d);
        all(d.el, "[data-action='volume-remove']")[1]?.click();
        all(d.el, "[data-action='volume-remove']")[1]?.click();
        expect(lastQueued(d.writer).after.volumes.map((v) => v.name)).toEqual(["Volume 1", "Volume 4"]);
        await settle();
        expect(Notice.shown.filter((n) => n === NOTICE)).toHaveLength(1);
    });

    it("removing the last volume does not lock, and neither does removing from a locked comic", async () => {
        Notice.shown.length = 0;
        const one = openDetail(fakeComic({ volumes: volumes({}) }));
        click(one.el, "[data-action='volume-remove']");
        expect(lastQueued(one.writer).after.totalsLocked).toBe(false);
        const locked = openDetail(fakeComic({ totalsLocked: true, volumes: volumes({}, {}) }));
        all(locked.el, "[data-action='volume-remove']")[0]?.click();
        await settle();
        expect(Notice.shown).not.toContain(NOTICE);
    });

    it("shows the lock in volume and chapter mode and a click saves the flipped value", () => {
        for (const entry of [fakeComic({ volumes: volumes({}) }), fakeComic({ totalsLocked: true })]) {
            const { el, writer } = openDetail(entry);
            expect(lockBtn(el).getAttribute("aria-pressed")).toBe(String(entry.totalsLocked));
            lockBtn(el).click();
            expect(lastQueued(writer).after.totalsLocked).toBe(!entry.totalsLocked);
            expect(lockBtn(el).getAttribute("aria-pressed")).toBe(String(!entry.totalsLocked));
        }
    });
});
