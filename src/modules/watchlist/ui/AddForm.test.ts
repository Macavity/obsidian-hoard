import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { detailsOf, hitOf } from "../../../shared/api/fields";
import type { EntryDraft } from "../domain/newEntry";
import { type AddFormOptions, type AddFormSettings, mountAddForm } from "./AddForm";
import { formDriver } from "../../../../test/helpers/formDriver";

const SETTINGS: AddFormSettings = {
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
    watchPlatforms: [{ name: "Netflix", color: "#e50914" }],
};

const DARK = detailsOf(hitOf("tmdb", "series", { imdbId: "tt5753856", tmdbId: 70523, title: "Dark", releaseDate: "2017-12-01", posterUrl: "https://img.example/dark.jpg" }), {
    url: "https://www.imdb.com/title/tt5753856/",
    runtime: 53,
    seasons: [{ number: 1, name: "Season 1", episodes: 10, releaseDate: "2017-12-01" }, { number: 2, name: "Season 2", episodes: 8, releaseDate: "2019-06-21" }],
    director: ["Baran bo Odar"],
});

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

function mount(opts: Partial<AddFormOptions> = {}) {
    const host = document.body.createDiv();
    const onAdd = vi.fn((_draft: EntryDraft) => Promise.resolve());
    const form = mountAddForm(host, { settings: SETTINGS, phone: false, nameTaken: () => false, categories: () => [], onAdd, ...opts });
    const added = (): EntryDraft => {
        const call = onAdd.mock.calls.at(-1);
        if (!call) throw new Error("nothing added");
        return call[0];
    };
    return { host, form, onAdd, added, ...formDriver(host) };
}

describe("mountAddForm: fields (R1, R2)", () => {
    it("starts with the type, unchosen, then name, episodes, duration, release date, link, status, priority, rating, start, category", () => {
        const { host, field } = mount();
        const labels = Array.from(host.querySelectorAll("[aria-label]")).map((f) => f.getAttribute("aria-label"));
        expect(labels.filter((l) => !l?.endsWith("star") && !l?.endsWith("stars"))).toEqual([
            "Type", "Title", "Episodes", "Duration (min)", "Release date", "External link", "Status", "Priority", "Date started", "Category", "Platform",
        ]);
        expect(field<HTMLSelectElement>("Type").value).toBe("");
        expect(field<HTMLSelectElement>("Status").value).toBe("Plan to watch");
        expect(field<HTMLSelectElement>("Priority").value).toBe("Medium");
        expect(host.querySelector(".hoard-star-rating__label")?.textContent).toBe("Not rated");
    });

    it("offers every status but To be released", () => {
        const { field } = mount();
        expect(Array.from(field<HTMLSelectElement>("Status").options).map((o) => o.value)).toEqual(["Watching", "Plan to watch", "Completed", "Dropped"]);
    });

    it("preselects the first priority when Medium is gone, none without a vocabulary", () => {
        expect(mount({ settings: { ...SETTINGS, priorities: [{ name: "Soon", color: "#111111" }, { name: "Later", color: "#222222" }] } }).field<HTMLSelectElement>("Priority").value).toBe("Soon");
        expect(mount({ settings: { ...SETTINGS, priorities: [] } }).field<HTMLSelectElement>("Priority").value).toBe("");
    });

    it("hides the episodes for a film", () => {
        const { host, pick } = mount();
        const hidden = (): boolean => host.querySelector('[aria-label="Episodes"]')?.closest(".hoard-form__row--hidden") !== null;
        expect(hidden()).toBe(false);
        pick("Type", "Movie");
        expect(hidden()).toBe(true);
        pick("Type", "Anime");
        expect(hidden()).toBe(false);
    });

    it("takes half stars when they are on: the left half of the fourth star is 3.5", async () => {
        const { host, pick, type, submit, added } = mount({ settings: { ...SETTINGS, halfStarRatings: true } });
        pick("Type", "Movie");
        type("Title", "Heat");
        host.querySelectorAll(".hoard-star-rating__star")[3]?.dispatchEvent(new MouseEvent("click", { detail: 1, clientX: -1 }));
        expect(host.querySelector(".hoard-star-rating__label")?.textContent).toBe("Great");
        await submit();
        expect(added().rating).toBe(3.5);
    });

    it("stacks the rows on the phone", () => {
        expect(mount({ phone: true }).host.querySelector(".hoard-form--phone")).not.toBeNull();
    });
});

describe("mountAddForm: refused (R1, R3)", () => {
    it("adds nothing without a type and marks the field", async () => {
        const { field, type, submit, onAdd } = mount();
        type("Title", "Dark");
        await submit();
        expect(onAdd).not.toHaveBeenCalled();
        expect(field("Type").classList.contains("hoard-form__input--missing")).toBe(true);
        expect(field("Type").getAttribute("aria-invalid")).toBe("true");
        expect(Notice.shown).toContain("Please choose a type.");
    });

    it("clears the mark once a type is picked", async () => {
        const { field, pick, submit } = mount();
        await submit();
        pick("Type", "Series");
        expect(field("Type").classList.contains("hoard-form__input--missing")).toBe(false);
    });

    it("adds nothing for an empty name and says so", async () => {
        const { pick, type, submit, onAdd } = mount();
        pick("Type", "Movie");
        type("Title", "  ");
        await submit();
        expect(onAdd).not.toHaveBeenCalled();
        expect(Notice.shown).toContain("Please enter a title name.");
    });
});

describe("mountAddForm: the draft (R5)", () => {
    it("takes every field it shows, trimmed", async () => {
        const { pick, type, date, submit, added } = mount();
        pick("Type", "Anime");
        type("Title", " Frieren ");
        type("Episodes", "28");
        type("Duration (min)", "24");
        date("Release date", "2023-09-29");
        type("External link", " https://example.com ");
        pick("Status", "Watching");
        pick("Priority", "High");
        date("Date started", "01/10/2023");
        await submit();
        expect(added()).toMatchObject({
            name: "Frieren", type: "Anime", runtime: 24, releaseDate: "2023-09-29", url: "https://example.com", status: "Watching", priority: "High", dateStarted: "2023-10-01", category: [],
        });
        expect(added().seasons).toEqual([{ name: "Season 1", episodes: 28, watched: [], skipped: [], releaseDate: "", malId: 0 }]);
    });

    it("gives a film no seasons and a series without episodes none either", async () => {
        const film = mount();
        film.pick("Type", "Series");
        film.type("Episodes", "8");
        film.pick("Type", "Movie");
        film.type("Title", "Heat");
        await film.submit();
        expect(film.added().seasons).toEqual([]);
        const empty = mount();
        empty.pick("Type", "Series");
        empty.type("Title", "Scrubs");
        await empty.submit();
        expect(empty.added().seasons).toEqual([]);
    });

    it("can save without priority", async () => {
        const { pick, type, submit, added } = mount();
        pick("Type", "Movie");
        type("Title", "Heat");
        pick("Priority", "");
        await submit();
        expect(added().priority).toBe("");
    });

    it("blocks a second click while the entry is added", async () => {
        let finish: () => void = () => undefined;
        const onAdd = vi.fn(() => new Promise<void>((r) => (finish = r)));
        const { pick, type, button } = mount({ onAdd });
        pick("Type", "Movie");
        type("Title", "Heat");
        button("Add to hoard").click();
        button("Add to hoard").click();
        await vi.waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
        finish();
        await new Promise((r) => setTimeout(r, 0));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });

    it("stays usable and logs when adding throws", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { pick, type, submit, button } = mount({ onAdd: vi.fn(() => Promise.reject(new Error("disk"))) });
        pick("Type", "Movie");
        type("Title", "Heat");
        await submit();
        expect(error).toHaveBeenCalledWith("[Hoard] could not save the entry", expect.any(Error));
        expect(button("Add to hoard").disabled).toBe(false);
        error.mockRestore();
    });

    it("leaves nothing behind once destroyed", () => {
        const { host, form, field } = mount();
        field("Date started").click();
        expect(document.body.querySelector(".hoard-date-picker__panel")).not.toBeNull();
        form.destroy();
        expect(host.childElementCount).toBe(0);
        expect(document.body.querySelector(".hoard-date-picker__panel")).toBeNull();
    });
});

describe("mountAddForm: category", () => {
    it("starts empty, suggests the categories in use and saves the chips", async () => {
        const { host, field, pick, type, submit, added } = mount({ categories: () => ["Crime", "Heist"] });
        pick("Type", "Movie");
        type("Title", "Heat");
        const input = field<HTMLInputElement>("Category");
        input.dispatchEvent(new Event("focus"));
        expect(Array.from(host.querySelectorAll(".hoard-chips__suggestion"), (s) => s.textContent)).toEqual(["Crime", "Heist"]);
        host.querySelector(".hoard-chips__suggestion")?.dispatchEvent(new MouseEvent("mousedown"));
        input.value = "Los Angeles";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await submit();
        expect(added().category).toEqual(["Crime", "Los Angeles"]);
    });
});

describe("mountAddForm: platform", () => {
    it("saves a configured platform and drops one that is not", async () => {
        const { field, pick, type, submit, added } = mount();
        pick("Type", "Movie");
        type("Title", "Heat");
        const input = field<HTMLInputElement>("Platform");
        for (const name of ["netflix", "Hulu"]) {
            input.value = name;
            input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        }
        await submit();
        expect(added().platform).toEqual(["Netflix"]);
    });
});

describe("mountAddForm: prefilled from a hit", () => {
    it("presets type, title and the media fields, shows the seasons as a line and starts with no category", () => {
        const { host, field } = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        expect(field<HTMLSelectElement>("Type").value).toBe("Series");
        expect(field<HTMLInputElement>("Title").value).toBe("Dark");
        expect(field<HTMLInputElement>("Episodes").value).toBe("18");
        expect(field<HTMLInputElement>("Duration (min)").value).toBe("53");
        expect(field<HTMLInputElement>("Release date").value).toBe("01/12/2017");
        expect(field<HTMLInputElement>("External link").value).toBe("https://www.imdb.com/title/tt5753856/");
        expect(host.querySelector(".hoard-chips__chip")).toBeNull();
        const info = Array.from(host.querySelectorAll(".hoard-form__row")).find((r) => r.querySelector(".setting-item-name")?.textContent === "Seasons");
        expect(info?.querySelector(".setting-item-description")?.textContent).toBe("Season 1 · 10, Season 2 · 8");
    });

    it("saves the ids, the cover and the source's seasons, never its credits", async () => {
        const { submit, added } = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        await submit();
        expect(added()).toMatchObject({ imdbId: "tt5753856", tmdbId: 70523, malId: 0, cover: "https://img.example/dark.jpg", runtime: 53, releaseDate: "2017-12-01" });
        expect(added().director).toBeUndefined();
        expect(added().seasons?.map((s) => [s.name, s.episodes, s.releaseDate])).toEqual([["Season 1", 10, "2017-12-01"], ["Season 2", 8, "2019-06-21"]]);
    });

    it("makes one season of a changed episode count", async () => {
        const { type, submit, added } = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        type("Episodes", "26");
        await submit();
        expect(added().seasons?.map((s) => [s.name, s.episodes])).toEqual([["Season 1", 26]]);
    });

    it("hides the episodes of a preset film and presets the title of an entry by hand", () => {
        const { host, field } = mount({ prefill: { type: "Movie", name: "heat" } });
        expect(host.querySelector('[aria-label="Episodes"]')?.closest(".hoard-form__row--hidden")).not.toBeNull();
        expect(field<HTMLInputElement>("Title").value).toBe("heat");
        expect(Array.from(host.querySelectorAll(".setting-item-name"), (n) => n.textContent)).not.toContain("Seasons");
    });
});

describe("mountAddForm: seasons lock", () => {
    const LABEL = "Keep seasons as they are";
    const box = (host: HTMLElement) => host.querySelector<HTMLInputElement>(`[aria-label="${LABEL}"]`);

    it("shows only for a series with source seasons", () => {
        expect(box(mount().host)).toBeNull();
        expect(box(mount({ prefill: { type: "Series", name: "Dark", details: DARK } }).host)?.checked).toBe(false);
        const film = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        film.pick("Type", "Movie");
        expect(box(film.host)?.closest(".hoard-form__row--hidden")).not.toBeNull();
    });

    it("switches on when the episodes leave the source's total, not again after a manual off, and is saved", async () => {
        const { host, type, submit, added } = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        type("Episodes", "26");
        expect(box(host)?.checked).toBe(true);
        const el = box(host) as HTMLInputElement;
        el.checked = false;
        el.dispatchEvent(new Event("change"));
        type("Episodes", "27");
        expect(el.checked).toBe(false);
        type("Episodes", "18");
        type("Episodes", "30");
        expect(el.checked).toBe(true);
        await submit();
        expect(added().seasonsLocked).toBe(true);
    });

    it("saves false untouched", async () => {
        const { submit, added } = mount({ prefill: { type: "Series", name: "Dark", details: DARK } });
        await submit();
        expect(added().seasonsLocked).toBe(false);
    });
});
