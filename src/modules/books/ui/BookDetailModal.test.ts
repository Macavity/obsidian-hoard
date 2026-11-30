import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menu, Notice } from "../../../../test/__mocks__/obsidian";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import type { BooksRead } from "../services/booksReader";
import { type BookDetailActions, BookDetailModal, type BookDetailSettings, type BookDetailWrite } from "./BookDetailModal";

const SETTINGS: BookDetailSettings = {
    comicStatusColors: { "Reading": "#s1", "Plan to read": "#s2", "Completed": "#s3", "To be released": "#s4", "Dropped": "#s5" },
    typeColors: { Movie: "#1", Series: "#2", Anime: "#3", Comics: "#4", Books: "#8A8A7A" },
    ratingTiers: [
        { label: "Poor", color: "#r1" },
        { label: "Fair", color: "#r2" },
        { label: "Good", color: "#r3" },
        { label: "Great", color: "#r4" },
        { label: "Masterpiece", color: "#r5" },
    ],
    halfStarRatings: false,
    readPlatforms: [{ name: "Kindle", color: "#abc" }],
    dateFormat: "european",
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: true,
};

/** The reader's entries; `replace` and `drop` notify like a change in the vault. */
class Store implements BooksRead {
    private readonly map = new Map<string, BookEntry>();
    private readonly listeners = new Set<() => void>();
    list(): readonly BookEntry[] {
        return [...this.map.values()];
    }
    get(id: string): BookEntry | undefined {
        return this.map.get(id);
    }
    onChange(cb: () => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }
    put(entry: BookEntry): void {
        this.map.set(entry.id, entry);
    }
    replace(entry: BookEntry): void {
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
        save: vi.fn((before: BookEntry, after: BookEntry) => {
            store.put(after);
            return Promise.resolve({ id: before.id, ok: true });
        }),
        queueSave: vi.fn((_before: BookEntry, _after: BookEntry): void => undefined),
        flush: vi.fn(() => Promise.resolve()),
        setNotes: vi.fn((id: string, text: string) => {
            notes.set(id, text);
            return Promise.resolve();
        }),
        readNotes: vi.fn((id: string) => Promise.resolve(notes.get(id) ?? "")),
    } satisfies BookDetailWrite;
}

const modals: BookDetailModal[] = [];

interface Options {
    phone?: boolean;
    notes?: string;
    withEdit?: boolean;
    noteExists?: boolean;
    confirm?: boolean;
}

function openDetail(entry: BookEntry, opts: Options = {}) {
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
        authorOf: (e: BookEntry) => e.author,
    } satisfies BookDetailActions;
    const modal = new BookDetailModal({} as App, entry.id, store, writer, { get: () => SETTINGS }, actions, () => opts.phone ?? false);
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

const lastQueued = (writer: ReturnType<typeof fakeWriter>): { before: BookEntry; after: BookEntry } => {
    const call = writer.queueSave.mock.calls.at(-1);
    if (!call) throw new Error("nothing queued");
    return { before: call[0], after: call[1] };
};
const lastSave = (writer: ReturnType<typeof fakeWriter>): BookEntry => {
    const call = writer.save.mock.calls.at(-1);
    if (!call) throw new Error("nothing saved");
    return call[1];
};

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

describe("BookDetailModal pages", () => {
    it("+1 queues a save through the rules and never saves at once", () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 99, totalPages: 100, status: "Reading" }));
        click(el, "[data-action='page-plus']");
        expect(writer.queueSave).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ pagesRead: 100, status: "Completed" }));
        expect(writer.save).not.toHaveBeenCalled();
        expect(q<HTMLButtonElement>(el, "[data-action='page-plus']").disabled).toBe(true);
    });

    it("−1 takes a page back and is off at 0", () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 1 }));
        click(el, "[data-action='page-minus']");
        expect(lastQueued(writer).after.pagesRead).toBe(0);
        expect(fieldValue(el, "[data-field='pages-read']")).toBe("0");
        expect(q<HTMLButtonElement>(el, "[data-action='page-minus']").disabled).toBe(true);
    });

    it("builds on the queued state while the reader has not changed", () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 2 }));
        click(el, "[data-action='page-plus']");
        click(el, "[data-action='page-plus']");
        expect(lastQueued(writer).after.pagesRead).toBe(4);
        expect(lastQueued(writer).before.pagesRead).toBe(2);
        expect(fieldValue(el, "[data-field='pages-read']")).toBe("4");
        expect(q(el, ".hoard-detail__stat-line").textContent).toBe("p. 4");
    });

    it("sets the pages read from the field, cut at the known total", () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 2, totalPages: 300 }));
        type(el, "[data-field='pages-read']", "40");
        expect(lastQueued(writer).after.pagesRead).toBe(40);
        type(el, "[data-field='pages-read']", "999");
        expect(lastQueued(writer).after.pagesRead).toBe(300);
    });

    it("edits the total in a plain field; empty means unknown", () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 2, totalPages: 0 }));
        expect(fieldValue(el, "[data-field='total-pages']")).toBe("");
        type(el, "[data-field='total-pages']", "120");
        expect(writer.queueSave).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ totalPages: 120 }));
        type(el, "[data-field='total-pages']", "");
        expect(lastQueued(writer).after.totalPages).toBe(0);
    });

    it("shows the progress with a bar once the total is known", () => {
        const { el } = openDetail(fakeBook({ pagesRead: 3, totalPages: 12 }));
        expect(q(el, ".hoard-detail__stat-line").textContent).toBe("p. 3/12 · 25%");
        expect(el.querySelector(".hoard-detail__bar")).not.toBeNull();
    });

    it("re-renders when the note changes underneath", () => {
        const { el, store } = openDetail(fakeBook({ id: "Books/A", pagesRead: 2 }));
        store.replace(fakeBook({ id: "Books/A", pagesRead: 9 }));
        expect(fieldValue(el, "[data-field='pages-read']")).toBe("9");
    });

    it("queues nothing once the reader has lost the entry", () => {
        const { el, writer, store, modal } = openDetail(fakeBook({ id: "Books/A" }));
        const plus = q<HTMLButtonElement>(el, "[data-action='page-plus']");
        // the view closes when the entry goes; a click that still reaches the button does nothing
        store.drop("Books/A");
        expect(modal.containerEl.isConnected).toBe(false);
        plus.click();
        expect(writer.queueSave).not.toHaveBeenCalled();
    });
});

describe("BookDetailModal header and fields", () => {
    it("shows cover placeholder, title, authors, status, categories, platform and link", () => {
        const { el } = openDetail(fakeBook({ name: "Dune", author: ["Frank Herbert"], status: "Reading", category: ["SF"], platform: ["Kindle"], url: "https://example.com/d" }));
        expect(q(el, ".hoard-detail__cover-placeholder").textContent).toBe("D");
        expect(q(el, ".hoard-detail__title").textContent).toBe("Dune");
        expect(q(el, ".hoard-detail__author").textContent).toBe("by Frank Herbert");
        expect(q(el, ".hoard-detail__status").textContent).toBe("Reading");
        expect(q(el, ".hoard-detail__category").textContent).toBe("SF");
        expect(q(el, ".hoard-detail__platform").getAttribute("style")).toContain("#abc");
        expect(q(el, ".hoard-detail__link").getAttribute("href")).toBe("https://example.com/d");
    });

    it("shows the cover image from a web address", () => {
        const { el } = openDetail(fakeBook({ cover: "https://example.com/c.jpg" }));
        expect(q(el, ".hoard-detail__cover-image").getAttribute("src")).toBe("https://example.com/c.jpg");
    });

    it("offers every status but To be released, which shows as set", async () => {
        const { el, writer } = openDetail(fakeBook({ status: "To be released" }));
        expect(q(el, ".hoard-detail__status").textContent).toBe("To be released");
        q(el, ".hoard-detail__status").click();
        expect(Menu.lastShown?.items.map((i) => i.title)).toEqual(["Reading", "Plan to read", "Completed", "Dropped"]);
        Menu.lastShown?.items.find((i) => i.title === "Dropped")?.trigger();
        await settle();
        expect(lastSave(writer).status).toBe("Dropped");
    });

    it("sets a status by hand through flush and save, without touching the progress", async () => {
        const { el, writer } = openDetail(fakeBook({ pagesRead: 2, totalPages: 9, status: "Reading" }));
        q(el, ".hoard-detail__status").click();
        Menu.lastShown?.items.find((i) => i.title === "Completed")?.trigger();
        await settle();
        expect(writer.flush).toHaveBeenCalled();
        expect(lastSave(writer)).toMatchObject({ status: "Completed", pagesRead: 2 });
        expect(lastSave(writer).lastRead).not.toBe("");
    });

    it("shows a status outside the vocabulary as written", () => {
        const { el } = openDetail(fakeBook({ status: "Reread" }));
        expect(q(el, ".hoard-detail__status").textContent).toBe("Reread");
    });

    it("saves a rating at once", async () => {
        const { el, writer } = openDetail(fakeBook());
        all(el, ".hoard-star-rating__star")[3]?.click();
        await settle();
        expect(lastSave(writer).rating).toBe(4);
    });

    it("saves a typed start date as ISO and labels the second date Finished", async () => {
        const { el, writer } = openDetail(fakeBook());
        expect(all(el, ".hoard-detail__date .hoard-detail__label").map((l) => l.textContent)).toEqual(["Started", "Finished", "Release date"]);
        await enterDate(el, 0, "5.3.2026");
        expect(lastSave(writer).dateStarted).toBe("2026-03-05");
    });

    it("sets To be released when a future release date is entered", async () => {
        const { el, writer } = openDetail(fakeBook({ status: "Reading" }));
        await enterDate(el, 2, "2999-01-01");
        expect(lastSave(writer)).toMatchObject({ releaseDate: "2999-01-01", status: "To be released" });
    });

    it("loads the notes of the note and saves a change when the field is left", async () => {
        const { el, writer } = openDetail(fakeBook(), { notes: "first" });
        await settle();
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        expect(field.value).toBe("first");
        field.value = "second";
        field.dispatchEvent(new Event("input"));
        field.dispatchEvent(new Event("blur"));
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Books/Dune", "second");
    });

    it("uses the phone layout classes", () => {
        const { el } = openDetail(fakeBook(), { phone: true });
        expect(el.classList.contains("hoard-detail--phone")).toBe(true);
        expect(el.querySelector(".hoard-detail__header-top .hoard-detail__rating")).not.toBeNull();
    });
});

describe("BookDetailModal footer and actions", () => {
    it("has no Edit button without openEdit and closes before calling it when given", () => {
        expect(openDetail(fakeBook()).el.querySelector(".hoard-detail__footer .mod-cta")).toBeNull();
        const { el, actions, modal } = openDetail(fakeBook(), { withEdit: true });
        click(el, ".hoard-detail__footer .mod-cta");
        expect(actions.openEdit).toHaveBeenCalledWith("Books/Dune");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("opens the note and closes, or stays open with a notice when it is gone", () => {
        const first = openDetail(fakeBook());
        click(first.el, ".hoard-detail__open-note");
        expect(first.actions.openNote).toHaveBeenCalledWith("Books/Dune");
        expect(first.modal.containerEl.isConnected).toBe(false);
        const gone = openDetail(fakeBook({ id: "Books/B" }), { noteExists: false });
        click(gone.el, ".hoard-detail__open-note");
        expect(gone.modal.containerEl.isConnected).toBe(true);
        expect(Notice.shown).toEqual(["The note of this entry no longer exists."]);
    });

    it("hands the favourite to the action and shows it once the reader reports it", () => {
        const { el, actions, store } = openDetail(fakeBook());
        click(el, ".hoard-detail__favorite");
        expect(actions.toggleFavorite).toHaveBeenCalledWith("Books/Dune");
        expect(q(el, ".hoard-detail__favorite").classList.contains("is-active")).toBe(false);
        store.replace(fakeBook({ favorite: true }));
        expect(q(el, ".hoard-detail__favorite").classList.contains("is-active")).toBe(true);
    });

    it("repaints the cover when a fetched cover arrives", () => {
        const { el, store } = openDetail(fakeBook());
        store.replace(fakeBook({ cover: "https://example.com/new.jpg" }));
        expect(q(el, ".hoard-detail__cover-image").getAttribute("src")).toBe("https://example.com/new.jpg");
    });

    it("removes the note after the question and closes", async () => {
        const { el, remove, modal, actions, writer } = openDetail(fakeBook({ name: "Dune" }));
        click(el, ".hoard-detail__footer .mod-warning");
        await settle();
        await settle();
        expect(actions.confirmRemove).toHaveBeenCalledWith("Dune");
        expect(writer.flush).toHaveBeenCalled();
        expect(remove).toHaveBeenCalledWith("Books/Dune");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("keeps note and view when the question is cancelled", async () => {
        const { el, remove, modal } = openDetail(fakeBook(), { confirm: false });
        click(el, ".hoard-detail__footer .mod-warning");
        await settle();
        expect(remove).not.toHaveBeenCalled();
        expect(modal.containerEl.isConnected).toBe(true);
    });

    it("closes when the entry is gone", () => {
        const { modal, store } = openDetail(fakeBook({ id: "Books/A" }));
        store.drop("Books/A");
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("closes at once for an id the reader does not know", () => {
        const modal = new BookDetailModal({} as App, "Books/None", new Store(), fakeWriter(new Store(), new Map()), { get: () => SETTINGS }, { openNote: () => true, toggleFavorite: vi.fn(), confirmRemove: vi.fn(), remove: vi.fn(), authorOf: () => [] }, () => false);
        modals.push(modal);
        modal.open();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(() => modal.current()).toThrow();
    });

    it("flushes queued progress when it closes and saves the notes field", async () => {
        const { el, writer, modal } = openDetail(fakeBook());
        const field = q<HTMLTextAreaElement>(el, ".hoard-detail__notes-input");
        field.value = "typed";
        field.dispatchEvent(new Event("input"));
        modal.close();
        await settle();
        expect(writer.setNotes).toHaveBeenCalledWith("Books/Dune", "typed");
        expect(writer.flush).toHaveBeenCalled();
    });
});

describe("BookDetailModal sources and source data", () => {
    it("draws the sources section, redraws it and the authors when the source data changes, and cleans up on close", () => {
        const refresh = vi.fn((_id: string) => undefined);
        const destroy = vi.fn();
        let changed = (): void => undefined;
        const off = vi.fn();
        const onSourcesChange = vi.fn((cb: () => void) => {
            changed = cb;
            return off;
        });
        const store = new Store();
        const entry = fakeBook();
        store.put(entry);
        let authors = ["Note"];
        let publisher = "";
        const sources = {
            render: (host: HTMLElement, current: () => BookEntry) => {
                host.createDiv({ cls: "x-sources" });
                return { refresh: () => void refresh(current().id), destroy };
            },
        };
        const actions = { openNote: () => true, toggleFavorite: vi.fn(), confirmRemove: vi.fn(), remove: vi.fn(), authorOf: () => authors, publisherOf: () => publisher, sources, onSourcesChange };
        const modal = new BookDetailModal({} as App, entry.id, store, fakeWriter(store, new Map()), { get: () => SETTINGS }, actions, () => false);
        modal.open();
        expect(modal.contentEl.querySelector(".x-sources")).not.toBeNull();
        expect(modal.contentEl.querySelector("[data-field='publisher']")).toBeNull();
        authors = ["Cached"];
        publisher = "Ace";
        changed();
        expect(modal.contentEl.querySelector("[data-field='publisher']")?.textContent).toContain("Ace");
        expect(refresh).toHaveBeenCalledWith(entry.id);
        expect(modal.contentEl.textContent).toContain("Cached");
        modal.close();
        expect(off).toHaveBeenCalled();
        expect(destroy).toHaveBeenCalled();
    });
});

describe("BookDetailModal history", () => {
    it("shows the history lines, newest first", () => {
        const { el } = openDetail(fakeBook({ history: [
            { at: "2026-05-03 09:30", action: "status", detail: "Reading → Completed" },
            { at: "2026-05-04 08:00", action: "read", detail: "p: 12-15" },
        ] }));
        expect(all(el, ".hoard-detail__history-row").map((r) => r.querySelector(".hoard-detail__history-detail")?.textContent)).toEqual(["p: 12-15", "Reading → Completed"]);
    });

    it("shows no section without history", () => {
        const { el } = openDetail(fakeBook());
        expect(q(el, ".hoard-detail__history").classList.contains("is-empty")).toBe(true);
    });
});

describe("BookDetailModal totals lock", () => {
    const lockBtn = (el: HTMLElement): HTMLElement => q(el, ".hoard-lock-toggle");

    it("shows the lock at the page counter and a click saves the flipped value", () => {
        for (const entry of [fakeBook({ totalPages: 300 }), fakeBook({ totalsLocked: true })]) {
            const { el, writer } = openDetail(entry);
            expect(lockBtn(el).getAttribute("aria-pressed")).toBe(String(entry.totalsLocked));
            lockBtn(el).click();
            expect(lastQueued(writer).after.totalsLocked).toBe(!entry.totalsLocked);
            expect(lockBtn(el).getAttribute("aria-pressed")).toBe(String(!entry.totalsLocked));
        }
    });
});
