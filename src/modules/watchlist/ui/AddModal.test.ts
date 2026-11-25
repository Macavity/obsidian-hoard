import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import type { WatchlistWrite } from "../services/WatchlistWriter";
import { mountAddForm } from "./AddForm";
import { type AddSettings, AddModal } from "./AddModal";

const NOW = new Date(2026, 10, 24, 15, 30);
const TODAY = "2026-11-24";

const SETTINGS: AddSettings = {
    priorities: [{ name: "Low", color: "#111111" }, { name: "Medium", color: "#222222" }, { name: "High", color: "#333333" }],
    ratingTiers: [
        { label: "Poor", color: "#r1" },
        { label: "Fair", color: "#r2" },
        { label: "Good", color: "#r3" },
        { label: "Great", color: "#r4" },
        { label: "Masterpiece", color: "#r5" },
    ],
    halfStarRatings: false,
    dateFormat: "european",
    autoCompleteOnLastEpisode: true,
    setFinishDateAutomatically: true,
};

function fakeWriter(existing: WatchEntry[]) {
    return {
        create: vi.fn((entry: WatchEntry): Promise<string | null> => Promise.resolve(entry.id)),
        save: vi.fn(),
        setNotes: vi.fn(),
        readNotes: vi.fn(),
        remove: vi.fn(),
        queueSave: vi.fn(),
        saveQuiet: vi.fn(),
        flush: vi.fn(),
        nameTaken: vi.fn((name: string) => existing.some((e) => e.name.toLowerCase() === name.toLowerCase())),
    } satisfies WatchlistWrite;
}

const modals: AddModal[] = [];
afterEach(() => {
    for (const m of modals.splice(0)) m.close();
    Notice.shown.length = 0;
    document.body.empty();
});

/** Drives a form in `el` the way a user would. */
function driver(el: HTMLElement) {
    const field = <T extends HTMLElement>(label: string): T => {
        const found = el.querySelector<T>(`[aria-label="${label}"]`);
        if (!found) throw new Error(`no field ${label}`);
        return found;
    };
    const button = (text: string): HTMLButtonElement => {
        const found = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === text);
        if (!found) throw new Error(`no button ${text}`);
        return found;
    };
    return {
        field,
        button,
        type: (label: string, value: string): void => {
            const f = field<HTMLInputElement>(label);
            f.value = value;
            f.dispatchEvent(new Event("input"));
        },
        pick: (label: string, value: string): void => {
            const f = field<HTMLSelectElement>(label);
            f.value = value;
            f.dispatchEvent(new Event("change"));
        },
        date: (label: string, text: string): void => {
            const f = field<HTMLInputElement>(label);
            f.value = text;
            f.dispatchEvent(new Event("change"));
        },
        submit: async (): Promise<void> => {
            const btn = button("Add to hoard");
            btn.click();
            await vi.waitFor(() => expect(btn.disabled).toBe(false));
            await new Promise((r) => setTimeout(r, 0));
        },
    };
}

function openAdd(opts: { existing?: WatchEntry[]; settings?: Partial<AddSettings>; phone?: boolean } = {}) {
    const writer = fakeWriter(opts.existing ?? []);
    const settings = { ...SETTINGS, ...opts.settings };
    const modal = new AddModal({} as App, writer, { get: () => settings }, () => opts.phone ?? false, () => NOW);
    modals.push(modal);
    modal.open();
    const created = (): WatchEntry => {
        const call = writer.create.mock.calls.at(-1);
        if (!call) throw new Error("nothing created");
        return call[0];
    };
    return { modal, writer, el: modal.contentEl, created, ...driver(modal.contentEl) };
}

describe("AddModal: closing (add-by-hand G9)", () => {
    it("creates nothing and shows no notice when closed with filled fields", () => {
        const { modal, writer, pick, type } = openAdd();
        pick("Type", "Movie");
        type("Title", "Heat");
        modal.close();
        expect(writer.create).not.toHaveBeenCalled();
        expect(Notice.shown).toEqual([]);
    });
});

describe("AddModal: fields (R1, R2)", () => {
    it("starts with the type, unchosen, then name, episodes, duration, release date, link, status, priority, rating, start", () => {
        const { modal, el, field } = openAdd();
        expect(modal.titleEl.textContent).toBe("Add title");
        const labels = Array.from(el.querySelectorAll("[aria-label]")).map((f) => f.getAttribute("aria-label"));
        expect(labels.filter((l) => !l?.endsWith("star") && !l?.endsWith("stars"))).toEqual([
            "Type", "Title", "Episodes", "Duration (min)", "Release date", "External link", "Status", "Priority", "Date started",
        ]);
        expect(field<HTMLSelectElement>("Type").value).toBe("");
        expect(field<HTMLSelectElement>("Status").value).toBe("Plan to watch");
        expect(field<HTMLSelectElement>("Priority").value).toBe("Medium");
        expect(el.querySelector(".hoard-star-rating__label")?.textContent).toBe("Not rated");
    });

    it("offers every status but To be released", () => {
        const { field } = openAdd();
        expect(Array.from(field<HTMLSelectElement>("Status").options).map((o) => o.value)).toEqual(["Watching", "Plan to watch", "Completed", "Dropped"]);
    });

    it("preselects the first priority when Medium is gone, none without a vocabulary", () => {
        expect(openAdd({ settings: { priorities: [{ name: "Soon", color: "#111111" }, { name: "Later", color: "#222222" }] } }).field<HTMLSelectElement>("Priority").value).toBe("Soon");
        expect(openAdd({ settings: { priorities: [] } }).field<HTMLSelectElement>("Priority").value).toBe("");
    });

    it("hides the episodes for a film", () => {
        const { el, pick } = openAdd();
        const hidden = (): boolean => el.querySelector('[aria-label="Episodes"]')?.closest(".hoard-form__row--hidden") !== null;
        expect(hidden()).toBe(false);
        pick("Type", "Movie");
        expect(hidden()).toBe(true);
        pick("Type", "Anime");
        expect(hidden()).toBe(false);
    });

    it("takes half stars when they are on: the left half of the fourth star is 3.5", async () => {
        const { el, pick, type, submit, created } = openAdd({ settings: { halfStarRatings: true } });
        pick("Type", "Movie");
        type("Title", "Heat");
        el.querySelectorAll(".hoard-star-rating__star")[3]?.dispatchEvent(new MouseEvent("click", { detail: 1, clientX: -1 }));
        expect(el.querySelector(".hoard-star-rating__label")?.textContent).toBe("Great");
        await submit();
        expect(created().rating).toBe(3.5);
    });

    it("stacks the rows on the phone", () => {
        expect(openAdd({ phone: true }).el.querySelector(".hoard-form--phone")).not.toBeNull();
    });
});

describe("AddModal: refused (R1, R3)", () => {
    it("creates nothing without a type and marks the field", async () => {
        const { field, type, submit, writer } = openAdd();
        type("Title", "Dark");
        await submit();
        expect(writer.create).not.toHaveBeenCalled();
        expect(field("Type").classList.contains("hoard-form__input--missing")).toBe(true);
        expect(field("Type").getAttribute("aria-invalid")).toBe("true");
        expect(Notice.shown).toContain("Please choose a type.");
    });

    it("clears the mark once a type is picked", async () => {
        const { field, pick, submit } = openAdd();
        await submit();
        pick("Type", "Series");
        expect(field("Type").classList.contains("hoard-form__input--missing")).toBe(false);
    });

    it("creates nothing for an empty name and says so", async () => {
        const { modal, pick, type, submit, writer } = openAdd();
        pick("Type", "Movie");
        type("Title", "  ");
        await submit();
        expect(writer.create).not.toHaveBeenCalled();
        expect(Notice.shown).toContain("Please enter a title name.");
        expect(modal.containerEl.isConnected).toBe(true);
    });
});

describe("AddModal: creating (R5, R8)", () => {
    it("creates the note in the folder of the chosen type with defaults, says so and closes", async () => {
        const { modal, pick, type, submit, created } = openAdd();
        pick("Type", "Series");
        type("Title", " Dark ");
        type("Episodes", "10");
        await submit();
        expect(created()).toMatchObject({ id: "Series/Dark", type: "Series", name: "Dark", status: "Plan to watch", priority: "Medium", rating: 0 });
        expect(created().seasons).toEqual([{ name: "Season 1", episodes: 10, watched: [], skipped: [], releaseDate: "" }]);
        expect(created().dateAdded).toBe(NOW.toISOString());
        expect(Notice.shown).toContain('"Dark" added to Hoard.');
        expect(modal.containerEl.isConnected).toBe(false);
    });

    it("takes every field it shows", async () => {
        const { pick, type, date, submit, created } = openAdd();
        pick("Type", "Anime");
        type("Title", "Frieren");
        type("Duration (min)", "24");
        date("Release date", "2023-09-29");
        type("External link", " https://example.com ");
        pick("Status", "Watching");
        pick("Priority", "High");
        date("Date started", "01/10/2023");
        await submit();
        expect(created()).toMatchObject({ runtime: 24, releaseDate: "2023-09-29", url: "https://example.com", status: "Watching", priority: "High", dateStarted: "2023-10-01" });
    });

    it("gives a film no seasons and a series without episodes none either", async () => {
        const film = openAdd();
        film.pick("Type", "Series");
        film.type("Episodes", "8");
        film.pick("Type", "Movie");
        film.type("Title", "Heat");
        await film.submit();
        expect(film.created().seasons).toEqual([]);
        const empty = openAdd();
        empty.pick("Type", "Series");
        empty.type("Title", "Scrubs");
        await empty.submit();
        expect(empty.created().seasons).toEqual([]);
    });

    it("can save without priority", async () => {
        const { pick, type, submit, created } = openAdd();
        pick("Type", "Movie");
        type("Title", "Heat");
        pick("Priority", "");
        await submit();
        expect(created().priority).toBe("");
    });

    it("blocks a second click while the note is written", async () => {
        const { pick, type, button, writer } = openAdd();
        let finish: () => void = () => undefined;
        writer.create.mockImplementationOnce((e: WatchEntry) => new Promise((r) => (finish = () => r(e.id))));
        pick("Type", "Movie");
        type("Title", "Heat");
        button("Add to hoard").click();
        button("Add to hoard").click();
        await vi.waitFor(() => expect(writer.create).toHaveBeenCalledTimes(1));
        finish();
        await new Promise((r) => setTimeout(r, 0));
        expect(writer.create).toHaveBeenCalledTimes(1);
    });

    it("shows no success and stays open when the writer could not create the note", async () => {
        const { modal, pick, type, submit, writer } = openAdd();
        writer.create.mockResolvedValueOnce(null);
        pick("Type", "Movie");
        type("Title", "Heat");
        await submit();
        expect(Notice.shown).toEqual([]);
        expect(modal.containerEl.isConnected).toBe(true);
    });

    it("keeps the dialog open and logs when the note cannot be created", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { modal, pick, type, submit, writer } = openAdd();
        writer.create.mockRejectedValueOnce(new Error("disk"));
        pick("Type", "Movie");
        type("Title", "Heat");
        await submit();
        expect(modal.containerEl.isConnected).toBe(true);
        expect(error).toHaveBeenCalledWith("[Hoard] could not save the entry", expect.any(Error));
        error.mockRestore();
    });
});

describe("AddModal: Completed and release date (R6, R7)", () => {
    async function add(fill: (d: ReturnType<typeof openAdd>) => void, settings: Partial<AddSettings> = {}): Promise<WatchEntry> {
        const d = openAdd({ settings });
        fill(d);
        await d.submit();
        return d.created();
    }
    const chernobyl = (d: ReturnType<typeof openAdd>): void => {
        d.pick("Type", "Series");
        d.type("Title", "Chernobyl");
        d.type("Episodes", "5");
        d.pick("Status", "Completed");
    };
    const film = (d: ReturnType<typeof openAdd>): void => {
        d.pick("Type", "Movie");
        d.type("Title", "Heat");
        d.pick("Status", "Completed");
    };

    it("ticks every episode, stamps the finish date and drops the priority", async () => {
        const e = await add(chernobyl);
        expect(e.seasons[0]?.watched).toEqual([1, 2, 3, 4, 5]);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
    });

    it("leaves the finish date empty when the setting is off", async () => {
        const e = await add(chernobyl, { setFinishDateAutomatically: false });
        expect(e.seasons[0]?.watched).toHaveLength(5);
        expect(e.dateFinished).toBe("");
    });

    it("stamps a completed film's finish date per the setting, without priority", async () => {
        expect(await add(film)).toMatchObject({ dateFinished: TODAY, priority: "" });
        expect((await add(film, { setFinishDateAutomatically: false })).dateFinished).toBe("");
    });

    it("makes an entry with a future release date To be released", async () => {
        const e = await add((d) => {
            d.pick("Type", "Movie");
            d.type("Title", "Dune 3");
            d.date("Release date", "2027-05-01");
        });
        expect(e).toMatchObject({ status: "To be released", releaseDate: "2027-05-01" });
    });

    it("lets a future release date win over Completed: episodes stay ticked, finish date and priority stay", async () => {
        const e = await add((d) => {
            chernobyl(d);
            d.date("Release date", "2027-05-01");
        });
        expect(e).toMatchObject({ status: "To be released", dateFinished: TODAY, priority: "Medium" });
        expect(e.seasons[0]).toMatchObject({ watched: [1, 2, 3, 4, 5], releaseDate: "" });
    });
});

describe("AddModal: same name (R4)", () => {
    const existing = [series([], { name: "Dark" })];

    it("asks before adding a name any entry has, and Continue adds it once", async () => {
        const { el, pick, type, submit, button, writer, created } = openAdd({ existing });
        pick("Type", "Movie");
        type("Title", "dark");
        await submit();
        expect(writer.create).not.toHaveBeenCalled();
        expect(el.querySelector(".hoard-duplicate__text")?.textContent).toBe('"dark" already exists. Add anyway?');
        button("Continue").click();
        await vi.waitFor(() => expect(writer.create).toHaveBeenCalledTimes(1));
        expect(created().id).toBe("Movie/dark");
    });

    it("lets the second submit through, and a changed name asks again", async () => {
        const { el, pick, type, submit, writer } = openAdd({ existing });
        pick("Type", "Series");
        type("Title", "Dark");
        await submit();
        type("Title", "DARK");
        expect(el.querySelector(".hoard-duplicate")).toBeNull();
        await submit();
        expect(writer.create).not.toHaveBeenCalled();
        await submit();
        expect(writer.create).toHaveBeenCalledTimes(1);
    });
});

describe("mountAddForm in a foreign container", () => {
    it("hands the draft to its host and leaves nothing behind once destroyed", async () => {
        const host = document.body.createDiv();
        const onAdd = vi.fn(() => Promise.resolve());
        const form = mountAddForm(host, { settings: SETTINGS, phone: false, nameTaken: () => false, onAdd });
        const d = driver(host);
        d.pick("Type", "Movie");
        d.type("Title", "Heat");
        await d.submit();
        expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ name: "Heat", type: "Movie", status: "Plan to watch" }));
        d.field("Date started").click();
        expect(document.body.querySelector(".hoard-date-picker__panel")).not.toBeNull();
        form.destroy();
        expect(host.childElementCount).toBe(0);
        expect(document.body.querySelector(".hoard-date-picker__panel")).toBeNull();
    });
});
