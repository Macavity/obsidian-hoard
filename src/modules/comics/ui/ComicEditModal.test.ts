import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry, Volume } from "../domain/model";
import type { ComicsRead } from "../services/comicsReader";
import { ComicEditModal, type ComicEditWrite } from "./ComicEditModal";

const TODAY = "2026-11-26";
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [] };
const vols: Volume[] = [{ name: "Volume 1", read: true, releaseDate: "" }, { name: "Volume 2", read: false, releaseDate: "" }];

class Store implements ComicsRead {
    readonly map = new Map<string, ComicEntry>();
    list(): readonly ComicEntry[] {
        return [...this.map.values()];
    }
    get(id: string): ComicEntry | undefined {
        return this.map.get(id);
    }
    onChange(): () => void {
        return () => undefined;
    }
}

const modals: ComicEditModal[] = [];
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    Notice.shown.length = 0;
});

function openEdit(entry: ComicEntry, opts: { answer?: boolean; ok?: boolean; others?: ComicEntry[] } = {}) {
    const store = new Store();
    for (const e of [entry, ...(opts.others ?? [])]) store.map.set(e.id, e);
    const writer = {
        save: vi.fn((_before: ComicEntry, after: ComicEntry) => Promise.resolve({ id: after.id, ok: opts.ok ?? true })),
        flush: vi.fn(() => Promise.resolve()),
        nameTaken: vi.fn((name: string, exceptId?: string) => store.list().some((e) => e.id !== exceptId && e.name.toLowerCase() === name.toLowerCase())),
    } satisfies ComicEditWrite;
    const confirm = vi.fn((_name: string) => Promise.resolve(opts.answer ?? true));
    const modal = new ComicEditModal({} as App, entry.id, store, writer, { get: () => SETTINGS }, () => false, confirm, () => TODAY);
    modals.push(modal);
    modal.open();
    const el = modal.contentEl;
    const field = <T extends HTMLElement>(label: string): T => {
        const found = el.querySelector<T>(`[aria-label="${label}"]`);
        if (!found) throw new Error(`no field ${label}`);
        return found;
    };
    const type = (label: string, value: string): void => {
        const f = field<HTMLInputElement>(label);
        f.value = value;
        f.dispatchEvent(new Event("input"));
    };
    const pick = (label: string, value: string): void => {
        const f = field<HTMLSelectElement>(label);
        f.value = value;
        f.dispatchEvent(new Event("change"));
    };
    const submit = async (): Promise<void> => {
        const btn = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Save changes");
        if (!btn) throw new Error("no save button");
        btn.click();
        await vi.waitFor(() => expect(btn.disabled).toBe(false));
        await new Promise((r) => setTimeout(r, 0));
    };
    return { modal, store, writer, confirm, el, field, type, pick, submit };
}

describe("ComicEditModal", () => {
    it("is headed with the title and prefilled with the entry", () => {
        const { modal, field } = openEdit(fakeComic({ author: ["Chugong"], chaptersRead: 4, totalChapters: 200 }));
        expect(modal.titleEl.textContent).toBe("Edit: Solo Leveling");
        expect(field<HTMLInputElement>("Title").value).toBe("Solo Leveling");
        expect(field<HTMLInputElement>("Chapters read").value).toBe("4");
    });

    it("saves the change, keeps what the form does not show, says so and closes", async () => {
        const entry = fakeComic({ favorite: true, lastRead: "L", dateAdded: "A", chaptersRead: 4, status: "Reading" });
        const { modal, writer, type, submit } = openEdit(entry);
        type("Title", "Solo Leveling 2");
        await submit();
        expect(writer.flush).toHaveBeenCalled();
        expect(writer.save).toHaveBeenCalledWith(entry, { ...entry, name: "Solo Leveling 2" });
        expect(Notice.shown).toContain('"Solo Leveling 2" updated.');
        expect(document.body.contains(modal.containerEl)).toBe(false);
    });

    it("applies the edit to the entry as the reader holds it now", async () => {
        const { store, writer, type, submit } = openEdit(fakeComic({ favorite: false }));
        type("Title", "X");
        store.map.set("Comics/Solo Leveling", fakeComic({ favorite: true }));
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ name: "X", favorite: true });
    });

    it("switches a chapter comic to volumes without asking", async () => {
        const { writer, confirm, pick, type, submit } = openEdit(fakeComic({ chaptersRead: 12 }));
        pick("Track by", "volumes");
        type("Number of volumes", "2");
        await submit();
        expect(confirm).not.toHaveBeenCalled();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ chaptersRead: 12, volumes: [{ name: "Volume 1" }, { name: "Volume 2" }] });
    });

    it("asks before taking the volumes away and then removes them", async () => {
        const { writer, confirm, pick, submit, modal } = openEdit(fakeComic({ volumes: vols, chaptersRead: 12 }), { answer: true });
        pick("Track by", "chapters");
        await submit();
        expect(confirm).toHaveBeenCalledWith("Solo Leveling");
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ volumes: [], chaptersRead: 12 });
        expect(document.body.contains(modal.containerEl)).toBe(false);
    });

    it("changes nothing when the question is cancelled, and the form stays open", async () => {
        const { writer, pick, type, submit, modal } = openEdit(fakeComic({ volumes: vols }), { answer: false });
        type("Title", "Changed");
        pick("Track by", "chapters");
        await submit();
        expect(writer.save).not.toHaveBeenCalled();
        expect(document.body.contains(modal.containerEl)).toBe(true);
        expect(Notice.shown).toEqual([]);
    });

    it("does not ask when the comic stays in volume mode", async () => {
        const { confirm, type, submit } = openEdit(fakeComic({ volumes: vols }));
        type("Title", "Changed");
        await submit();
        expect(confirm).not.toHaveBeenCalled();
    });

    it("stays open without a notice when the write fails", async () => {
        const { modal, type, submit } = openEdit(fakeComic(), { ok: false });
        type("Title", "Changed");
        await submit();
        expect(document.body.contains(modal.containerEl)).toBe(true);
        expect(Notice.shown).toEqual([]);
    });

    it("asks for a name another comic has", async () => {
        const { el, writer, type, submit } = openEdit(fakeComic(), { others: [fakeComic({ id: "Comics/Other", name: "Other" })] });
        type("Title", "Other");
        await submit();
        expect(writer.nameTaken).toHaveBeenLastCalledWith("Other", "Comics/Solo Leveling");
        expect(el.querySelector(".hoard-duplicate")).not.toBeNull();
        expect(writer.save).not.toHaveBeenCalled();
    });

    it("closes with a notice when the note is gone", () => {
        const store = new Store();
        const modal = new ComicEditModal({} as App, "Comics/Gone", store, { save: vi.fn(), flush: vi.fn(), nameTaken: vi.fn() }, { get: () => SETTINGS }, () => false, () => Promise.resolve(true));
        modals.push(modal);
        modal.open();
        expect(document.body.contains(modal.containerEl)).toBe(false);
        expect(Notice.shown).toEqual(["The note of this entry no longer exists."]);
    });
});

describe("ComicEditModal totals lock", () => {
    const LABEL = "Keep volumes and chapters as they are";

    it("shows the toggle at the entry's value", () => {
        const { field } = openEdit(fakeComic({ totalsLocked: true }));
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
    });

    it("switches on when the chapter total is lowered, and saves it", async () => {
        const { field, type, submit, writer } = openEdit(fakeComic({ totalChapters: 100 }));
        expect(field<HTMLInputElement>(LABEL).checked).toBe(false);
        type("Total chapters", "50");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ totalChapters: 50, totalsLocked: true });
    });

    it("saves a manual switch", async () => {
        const { field, submit, writer } = openEdit(fakeComic());
        const el = field<HTMLInputElement>(LABEL);
        el.checked = true;
        el.dispatchEvent(new Event("change"));
        await submit();
        expect(writer.save.mock.calls[0]?.[1]).toMatchObject({ totalsLocked: true });
    });
});

