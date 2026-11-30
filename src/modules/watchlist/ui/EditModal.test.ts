import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { WatchlistRead } from "../services/WatchlistReader";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { EditModal } from "./EditModal";

const TODAY = "2026-11-24";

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

/** Applies saves to the store; a new name or type moves the entry to `<Type>/<name>`. */
function fakeWriter(store: Store) {
    return {
        create: vi.fn(),
        save: vi.fn((before: WatchEntry, after: WatchEntry) => {
            const id = after.name === before.name && after.type === before.type ? before.id : `${after.type}/${after.name}`;
            store.map.delete(before.id);
            store.map.set(id, { ...after, id });
            return Promise.resolve({ id, ok: true });
        }),
        setNotes: vi.fn(),
        readNotes: vi.fn(),
        remove: vi.fn(),
        queueSave: vi.fn(),
        saveQuiet: vi.fn(),
        flush: vi.fn(() => Promise.resolve()),
        nameTaken: vi.fn((name: string, exceptId?: string) => store.list().some((e) => e.id !== exceptId && e.name.toLowerCase() === name.toLowerCase())),
    } satisfies WatchlistWrite;
}

const modals: EditModal[] = [];
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    Notice.shown.length = 0;
});

function openEdit(entry: WatchEntry, opts: { others?: WatchEntry[]; phone?: boolean } = {}) {
    const store = new Store();
    for (const e of [entry, ...(opts.others ?? [])]) store.map.set(e.id, e);
    const writer = fakeWriter(store);
    const renamed = vi.fn();
    const modal = new EditModal({} as App, entry.id, store, writer, () => opts.phone ?? false, { get: () => ({ watchPlatforms: [] }) }, renamed, () => TODAY);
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
    const button = (text: string): HTMLButtonElement => {
        const found = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === text);
        if (!found) throw new Error(`no button ${text}`);
        return found;
    };
    const submit = async (): Promise<void> => {
        const btn = button("Save changes");
        btn.click();
        await vi.waitFor(() => expect(btn.disabled).toBe(false));
        await new Promise((r) => setTimeout(r, 0));
    };
    const lastSave = (): { before: WatchEntry; after: WatchEntry } => {
        const call = writer.save.mock.calls.at(-1);
        if (!call) throw new Error("nothing saved");
        return { before: call[0], after: call[1] };
    };
    return { modal, store, writer, renamed, el, field, type, pick, button, submit, lastSave };
}

describe("EditModal: fields (R1)", () => {
    it("is headed with the title and prefilled with the current state", () => {
        const e = series([{ episodes: 12 }], { runtime: 45, url: "https://u", cover: "https://c" });
        const { modal, field } = openEdit(e);
        expect(modal.titleEl.textContent).toBe("Edit: Dark");
        expect(field<HTMLInputElement>("Title").value).toBe("Dark");
        expect(field<HTMLSelectElement>("Type").value).toBe("Series");
        expect(field<HTMLInputElement>("Duration (min)").value).toBe("45");
        expect(field<HTMLInputElement>("External link").value).toBe("https://u");
        expect(field<HTMLInputElement>("Cover URL").value).toBe("https://c");
        expect(field<HTMLTextAreaElement>("Seasons").value).toBe("Season 1: 12");
    });

    it("has no status, priority, rating, dates or group fields, and no total input", () => {
        const { el } = openEdit(series([{ episodes: 12 }]));
        const labels = Array.from(el.querySelectorAll("input[aria-label], select[aria-label], textarea[aria-label]")).map((f) => f.getAttribute("aria-label"));
        expect(labels).toEqual(["Title", "Type", "Category", "Platform", "Duration (min)", "External link", "Cover URL", "Trailer URL", "Seasons", "Keep seasons as they are"]);
        expect(el.querySelector('input[name="totalEpisodes"]')).toBeNull();
    });

    it("shows no seasons field for a film, and one once the type becomes a series", () => {
        const { el, pick } = openEdit(movie());
        const seasons = (): HTMLElement | null => el.querySelector(".hoard-form__seasons");
        expect(seasons()?.classList.contains("hoard-form__seasons--hidden")).toBe(true);
        pick("Type", "Series");
        expect(seasons()?.classList.contains("hoard-form__seasons--hidden")).toBe(false);
        pick("Type", "Movie");
        expect(seasons()?.classList.contains("hoard-form__seasons--hidden")).toBe(true);
    });

    it("stacks the rows on the phone", () => {
        expect(openEdit(movie(), { phone: true }).el.querySelector(".hoard-form--phone")).not.toBeNull();
    });
});

describe("EditModal: seasons text (R2)", () => {
    it("shows the episode total as a derived value under the text, with the skipped count", () => {
        const { el, type } = openEdit(series([{ episodes: 12 }]));
        const total = (): string => el.querySelector(".hoard-form__total")?.textContent ?? "";
        expect(total()).toBe("Total episodes: 12");
        type("Seasons", "Season 1: 12\nSeason 2: 48 (5,8,33-37)");
        expect(total()).toBe("Total episodes: 60 · 7 to skip");
    });

    it("writes skip runs collapsed and a season date, and saves an untouched text without a change", async () => {
        const e = series([{ episodes: 10 }, { episodes: 48, skipped: [5, 8, 33, 34, 35, 36, 37] }, { episodes: 10, releaseDate: "2027-03-01" }]);
        const { field, submit, lastSave } = openEdit(e);
        expect(field<HTMLTextAreaElement>("Seasons").value).toBe("Season 1: 10\nSeason 2: 48 (5,8,33-37)\nSeason 3: 10 [2027-03-01]");
        await submit();
        expect(lastSave().after).toEqual(lastSave().before);
    });

    it("takes a name with a colon and ignores a line of another form", async () => {
        const { type, submit, lastSave } = openEdit(series([{ episodes: 12 }]));
        type("Seasons", "Re:Zero Part 2: 13\nnur ein Kommentar");
        await submit();
        expect(lastSave().after.seasons).toEqual([{ name: "Re:Zero Part 2", episodes: 13, watched: [], skipped: [], releaseDate: "", malId: 0 }]);
    });

    it("an empty text leaves the entry without seasons", async () => {
        const { type, submit, lastSave } = openEdit(series([{ episodes: 12 }]));
        type("Seasons", "");
        await submit();
        expect(lastSave().after.seasons).toEqual([]);
    });
});

describe("EditModal: saving (R3, R5–R7)", () => {
    it("changes only the runtime when only the runtime was edited", async () => {
        const e = series([{ episodes: 10, watched: [1] }], { status: "Watching", rating: 4, runtime: 45 });
        const { type, submit, lastSave } = openEdit(e);
        type("Duration (min)", "50");
        await submit();
        expect(lastSave()).toEqual({ before: e, after: { ...e, runtime: 50 } });
    });

    it("refuses an empty title with a notice and stays open", async () => {
        const { modal, type, submit, writer } = openEdit(movie());
        type("Title", "   ");
        await submit();
        expect(Notice.shown).toContain("Title name cannot be empty.");
        expect(writer.save).not.toHaveBeenCalled();
        expect(modal.containerEl.isConnected).toBe(true);
    });

    it("renames: says so, closes and hands the new id on", async () => {
        const { modal, type, submit, renamed } = openEdit(series([], { name: "Dark" }));
        type("Title", "Dark (2017)");
        await submit();
        expect(Notice.shown).toContain('"Dark (2017)" updated.');
        expect(modal.containerEl.isConnected).toBe(false);
        expect(renamed).toHaveBeenCalledWith("Series/Dark", "Series/Dark (2017)");
    });

    it("moves the note to the folder of the new type, seasons and progress unchanged", async () => {
        const e = series([{ episodes: 26, watched: [1, 2, 3] }], { id: "Series/Cowboy Bebop", name: "Cowboy Bebop" });
        const { pick, submit, lastSave, renamed, store } = openEdit(e);
        pick("Type", "Anime");
        await submit();
        expect(lastSave().after).toEqual({ ...e, type: "Anime" });
        expect(renamed).toHaveBeenCalledWith("Series/Cowboy Bebop", "Anime/Cowboy Bebop");
        expect(store.get("Anime/Cowboy Bebop")?.seasons[0]?.watched).toEqual([1, 2, 3]);
    });

    it("removes the cover when its address is cleared", async () => {
        const { type, submit, lastSave } = openEdit(movie({ cover: "https://example.com/a.jpg" }));
        type("Cover URL", "");
        await submit();
        expect(lastSave().after.cover).toBe("");
    });

    it("keeps a completed entry fully ticked after the episode count changes (R6)", async () => {
        const e = series([{ episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }], { status: "Completed" });
        const { type, submit, lastSave } = openEdit(e);
        type("Seasons", "Season 1: 12");
        await submit();
        expect(lastSave().after.seasons[0]?.watched).toHaveLength(12);
        expect(lastSave().after.status).toBe("Completed");
    });

    it("lets a renamed season keep the progress of its position (R7)", async () => {
        const e = series([{ episodes: 9, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { episodes: 10, watched: [1, 2] }]);
        const { type, submit, lastSave } = openEdit(e);
        type("Seasons", "Season 1: 9\nPart 2: 10");
        await submit();
        expect(lastSave().after.seasons[1]).toMatchObject({ name: "Part 2", watched: [1, 2] });
    });

    it("writes only its own fields over a change made elsewhere while it was open", async () => {
        const e = movie({ rating: 1 });
        const { store, type, submit, lastSave, writer } = openEdit(e);
        store.map.set(e.id, { ...e, rating: 5 });
        type("Duration (min)", "120");
        await submit();
        expect(writer.flush).toHaveBeenCalled();
        expect(lastSave().after).toMatchObject({ rating: 5, runtime: 120 });
    });

    it("Cancel closes without writing", () => {
        const { modal, button, writer } = openEdit(movie());
        button("Cancel").click();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(writer.save).not.toHaveBeenCalled();
    });
});

describe("EditModal: same name (R4)", () => {
    const solaris = movie({ id: "Movie/Solaris", name: "Solaris" });
    const dark = series([], { name: "Dark" });

    it("asks before saving under another entry's name, and Continue saves once and closes", async () => {
        const { modal, el, type, submit, button, writer } = openEdit(solaris, { others: [dark] });
        type("Title", "dark");
        await submit();
        expect(writer.save).not.toHaveBeenCalled();
        expect(el.querySelector(".hoard-duplicate__text")?.textContent).toBe('"dark" already exists. Save anyway?');
        button("Continue").click();
        await vi.waitFor(() => expect(writer.save).toHaveBeenCalledTimes(1));
        await vi.waitFor(() => expect(modal.containerEl.isConnected).toBe(false));
    });

    it("asks again after Cancel, and again after the name changed", async () => {
        const { el, type, submit, writer } = openEdit(solaris, { others: [dark] });
        type("Title", "dark");
        await submit();
        Array.from(el.querySelectorAll<HTMLButtonElement>(".hoard-duplicate button")).at(-1)?.click();
        await submit();
        expect(el.querySelectorAll(".hoard-duplicate")).toHaveLength(1);
        type("Title", "DARK");
        expect(el.querySelectorAll(".hoard-duplicate")).toHaveLength(0);
        await submit();
        expect(el.querySelectorAll(".hoard-duplicate")).toHaveLength(1);
        expect(writer.save).not.toHaveBeenCalled();
    });

    it("does not ask when the entry keeps its own name", async () => {
        const { submit, writer, el } = openEdit(dark, { others: [solaris] });
        await submit();
        expect(el.querySelector(".hoard-duplicate")).toBeNull();
        expect(writer.save).toHaveBeenCalledTimes(1);
    });
});

describe("EditModal: an entry that is gone", () => {
    it("closes on open with a notice when the entry no longer exists", () => {
        const store = new Store();
        const modal = new EditModal({} as App, "Movie/Gone", store, fakeWriter(store), () => false, { get: () => ({ watchPlatforms: [] }) }, vi.fn(), () => TODAY);
        modal.open();
        expect(modal.containerEl.isConnected).toBe(false);
        expect(Notice.shown).toContain("The note of this entry no longer exists.");
    });

    it("hands the save of an entry that vanished meanwhile to the writer, which reports it, and stays open", async () => {
        const { store, submit, writer, modal, type, lastSave } = openEdit(movie());
        store.map.clear();
        writer.save.mockResolvedValueOnce({ id: "Movie/Heat", ok: false });
        type("Duration (min)", "99");
        await submit();
        expect(lastSave().before.name).toBe("Heat");
        expect(Notice.shown).toEqual([]);
        expect(modal.containerEl.isConnected).toBe(true);
    });

    it("shows no success and stays open when the writer could not write", async () => {
        const { submit, writer, modal, renamed, type } = openEdit(movie());
        writer.save.mockResolvedValueOnce({ id: "Movie/Heat", ok: false });
        type("Title", "Heat 2");
        await submit();
        expect(Notice.shown).toEqual([]);
        expect(renamed).not.toHaveBeenCalled();
        expect(modal.containerEl.isConnected).toBe(true);
    });
});
