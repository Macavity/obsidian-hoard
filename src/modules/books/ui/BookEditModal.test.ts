import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import type { BooksRead } from "../services/booksReader";
import { BookEditModal, type BookEditWrite } from "./BookEditModal";

const TODAY = "2026-11-26";
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [] };

class Store implements BooksRead {
    readonly map = new Map<string, BookEntry>();
    list(): readonly BookEntry[] {
        return [...this.map.values()];
    }
    get(id: string): BookEntry | undefined {
        return this.map.get(id);
    }
    onChange(): () => void {
        return () => undefined;
    }
}

const modals: BookEditModal[] = [];
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    Notice.shown.length = 0;
});

function openEdit(entry: BookEntry, opts: { ok?: boolean } = {}) {
    const store = new Store();
    store.map.set(entry.id, entry);
    const writer = {
        save: vi.fn((_before: BookEntry, after: BookEntry) => Promise.resolve({ id: after.id, ok: opts.ok ?? true })),
        flush: vi.fn(() => Promise.resolve()),
        nameTaken: vi.fn(() => false),
    } satisfies BookEditWrite;
    const modal = new BookEditModal({} as App, entry.id, store, writer, { get: () => SETTINGS }, () => false, () => TODAY);
    modals.push(modal);
    modal.open();
    const el = modal.contentEl;
    const type = (label: string, value: string): void => {
        const f = el.querySelector<HTMLInputElement>(`[aria-label="${label}"]`);
        if (!f) throw new Error(`no field ${label}`);
        f.value = value;
        f.dispatchEvent(new Event("input"));
    };
    const submit = async (): Promise<void> => {
        const btn = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Save changes");
        if (!btn) throw new Error("no save button");
        btn.click();
        await vi.waitFor(() => expect(btn.disabled).toBe(false));
        await new Promise((r) => setTimeout(r, 0));
    };
    return { modal, store, writer, el, type, submit };
}

describe("BookEditModal", () => {
    it("is headed with the title and prefilled with the entry", () => {
        const { modal, el } = openEdit(fakeBook({ pagesRead: 4, totalPages: 200 }));
        expect(modal.titleEl.textContent).toBe("Edit: Dune");
        expect(el.querySelector<HTMLInputElement>('[aria-label="Pages read"]')?.value).toBe("4");
    });

    it("saves the change, keeps what the form does not show, says so and closes", async () => {
        const entry = fakeBook({ favorite: true, lastRead: "L", dateAdded: "A", status: "Reading" });
        const { modal, writer, type, submit } = openEdit(entry);
        type("Title", "Dune Messiah");
        await submit();
        expect(writer.flush).toHaveBeenCalled();
        expect(writer.save).toHaveBeenCalledWith(entry, { ...entry, name: "Dune Messiah" });
        expect(Notice.shown).toContain('"Dune Messiah" updated.');
        expect(document.body.contains(modal.containerEl)).toBe(false);
    });

    it("applies only what changed, to the entry as the reader holds it now", async () => {
        const { store, writer, type, submit } = openEdit(fakeBook({ pagesRead: 1 }));
        type("Title", "X");
        store.map.set("Books/Dune", fakeBook({ pagesRead: 50, favorite: true }));
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ name: "X", pagesRead: 50, favorite: true });
    });

    it("stays open without a notice when the write fails", async () => {
        const { modal, type, submit } = openEdit(fakeBook(), { ok: false });
        type("Title", "Changed");
        await submit();
        expect(document.body.contains(modal.containerEl)).toBe(true);
        expect(Notice.shown).toEqual([]);
    });
});

describe("BookEditModal totals lock", () => {
    const LABEL = "Keep the page total as it is";
    const toggle = (el: HTMLElement): HTMLInputElement => {
        const f = el.querySelector<HTMLInputElement>(`[aria-label="${LABEL}"]`);
        if (!f) throw new Error("no lock toggle");
        return f;
    };

    it("shows the toggle at the entry's value", () => {
        expect(toggle(openEdit(fakeBook({ totalsLocked: true })).el).checked).toBe(true);
    });

    it("switches on when the page total is lowered, and saves it", async () => {
        const { el, type, submit, writer } = openEdit(fakeBook({ totalPages: 500 }));
        expect(toggle(el).checked).toBe(false);
        type("Total pages", "400");
        expect(toggle(el).checked).toBe(true);
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ totalPages: 400, totalsLocked: true });
    });

    it("saves a manual switch", async () => {
        const { el, submit, writer } = openEdit(fakeBook());
        toggle(el).checked = true;
        toggle(el).dispatchEvent(new Event("change"));
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ totalsLocked: true });
    });
});
