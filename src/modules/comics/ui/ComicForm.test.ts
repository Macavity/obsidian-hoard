import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import { fakeComic } from "../domain/entryFakes";
import { draftOf } from "../domain/comicEdit";
import { blankDraft, type ComicDraft } from "../domain/newComic";
import { type ComicFormOptions, type ComicFormSettings, mountComicForm } from "./ComicForm";

const SETTINGS: ComicFormSettings = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso", readPlatforms: [{ name: "Tapas", color: "#abc" }] };

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

function mount(opts: Partial<ComicFormOptions> = {}) {
    const host = document.body.createDiv();
    const onSubmit = vi.fn((_draft: ComicDraft) => Promise.resolve());
    const form = mountComicForm(host, {
        settings: SETTINGS,
        phone: false,
        purpose: "add",
        initial: blankDraft(""),
        nameTaken: () => false,
        categories: () => [],
        authors: () => [],
        onSubmit,
        ...opts,
    });
    const d = formDriver(host);
    const submitted = (): ComicDraft => {
        const call = onSubmit.mock.calls.at(-1);
        if (!call) throw new Error("nothing submitted");
        return call[0];
    };
    const labels = (): (string | null)[] =>
        Array.from(host.querySelectorAll("[aria-label]"))
            .map((f) => f.getAttribute("aria-label"))
            .filter((l) => !l?.endsWith("star") && !l?.endsWith("stars"));
    const visible = (label: string): boolean => d.field(label).closest(".hoard-form__row--hidden") === null;
    const addChip = (label: string, text: string): void => {
        const input = d.field<HTMLInputElement>(label);
        input.value = text;
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    };
    const save = async (label: string): Promise<void> => {
        d.button(label).click();
        await vi.waitFor(() => expect(d.button(label).disabled).toBe(false));
    };
    return { host, form, onSubmit, submitted, labels, visible, addChip, save, ...d };
}

describe("mountComicForm: adding", () => {
    it("shows title, author, category, status, rating, mode, chapters, cover, link and dates, and no source ids", () => {
        const { labels } = mount();
        expect(labels()).toEqual([
            "Title", "Author", "Category", "Platform", "Status", "Track by", "Chapters read", "Total chapters", "Number of volumes", "Cover URL", "External link", "Date started", "Release date",
        ]);
    });

    it("starts on Plan to read, chapters, not rated, and offers no To be released", () => {
        const { field, host } = mount();
        expect(field<HTMLSelectElement>("Status").value).toBe("Plan to read");
        expect(Array.from(field<HTMLSelectElement>("Status").options).map((o) => o.value)).toEqual(["Reading", "Plan to read", "Completed", "Dropped"]);
        expect(field<HTMLSelectElement>("Track by").value).toBe("chapters");
        expect(host.querySelector(".hoard-star-rating__label")?.textContent).toBe("Not rated");
    });

    it("swaps the chapter fields for the number of volumes with the mode", () => {
        const { visible, pick } = mount();
        expect([visible("Chapters read"), visible("Total chapters"), visible("Number of volumes")]).toEqual([true, true, false]);
        pick("Track by", "volumes");
        expect([visible("Chapters read"), visible("Total chapters"), visible("Number of volumes")]).toEqual([false, false, true]);
        pick("Track by", "chapters");
        expect(visible("Number of volumes")).toBe(false);
    });

    it("hands on every field, trimmed, and the volume count in volume mode", async () => {
        const { type, pick, addChip, save, submitted } = mount();
        type("Title", "  Tower of God ");
        addChip("Author", "SIU");
        addChip("Category", "Manhwa");
        addChip("Platform", "Tapas");
        addChip("Platform", "Nowhere");
        pick("Status", "Reading");
        pick("Track by", "volumes");
        type("Number of volumes", "4");
        type("Cover URL", " https://c ");
        type("External link", "https://u");
        pick("Date started", "2026-11-01");
        await save("Add to hoard");
        expect(submitted()).toMatchObject({
            name: "Tower of God",
            author: ["SIU"],
            category: ["Manhwa"],
            platform: ["Tapas"],
            status: "Reading",
            mode: "volumes",
            volumeCount: 4,
            cover: "https://c",
            url: "https://u",
        });
    });

    it("hands on the chapter counters in chapter mode", async () => {
        const { type, save, submitted } = mount();
        type("Title", "Solo");
        type("Chapters read", "5");
        type("Total chapters", "40");
        await save("Add to hoard");
        expect(submitted()).toMatchObject({ mode: "chapters", chaptersRead: 5, totalChapters: 40 });
    });

    it("refuses an empty title with a notice", async () => {
        const { save, onSubmit } = mount();
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(Notice.shown).toContain("Please enter a title name.");
    });

    it("asks once for a name that is taken, and Continue saves", async () => {
        const { host, type, save, onSubmit } = mount({ nameTaken: (n) => n === "Solo" });
        type("Title", "Solo");
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(host.querySelector(".hoard-duplicate")?.textContent).toContain('"Solo" already exists. Add anyway?');
        host.querySelector<HTMLElement>(".hoard-duplicate .mod-cta")?.click();
        await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    });

    it("withdraws the warning when the title changes", async () => {
        const { host, type, save } = mount({ nameTaken: (n) => n === "Solo" });
        type("Title", "Solo");
        await save("Add to hoard");
        type("Title", "Solo 2");
        expect(host.querySelector(".hoard-duplicate")).toBeNull();
    });

    it("stacks the rows on the phone", () => {
        expect(mount({ phone: true }).host.querySelector(".hoard-form--phone")).not.toBeNull();
    });
});

describe("mountComicForm: editing", () => {
    const edit = (part = {}, opts: Partial<ComicFormOptions> = {}) =>
        mount({ purpose: "edit", initial: draftOf(fakeComic({ malId: 7, comicVineId: 9, wikidataId: "Q5", author: ["A"], ...part })), onCancel: vi.fn(), ...opts });

    it("starts from the entry and shows the source ids", () => {
        const { field, labels } = edit({ chaptersRead: 3, totalChapters: 9 });
        expect(field<HTMLInputElement>("Title").value).toBe("Solo Leveling");
        expect(field<HTMLInputElement>("Chapters read").value).toBe("3");
        expect(field<HTMLInputElement>("MAL ID").value).toBe("7");
        expect(field<HTMLInputElement>("Comic Vine ID").value).toBe("9");
        expect(field<HTMLInputElement>("Wikidata ID").value).toBe("Q5");
        expect(labels().slice(-3)).toEqual(["MAL ID", "Comic Vine ID", "Wikidata ID"]);
    });

    it("hands on the draft it started with when nothing changed", async () => {
        const entry = fakeComic({ status: "Reading", chaptersRead: 3, author: ["A"] });
        const { save, submitted } = mount({ purpose: "edit", initial: draftOf(entry), onCancel: vi.fn() });
        await save("Save changes");
        expect(submitted()).toEqual(draftOf(entry));
    });

    it("keeps a status that cannot be picked, such as To be released", () => {
        const { field } = edit({ status: "To be released" });
        expect(field<HTMLSelectElement>("Status").value).toBe("To be released");
        expect(Array.from(field<HTMLSelectElement>("Status").options).map((o) => o.value)).toContain("To be released");
    });

    it("shows no volume count for a comic that already has volumes", () => {
        const { visible, field } = edit({ volumes: [{ name: "Volume 1", read: false, releaseDate: "" }] });
        expect(field<HTMLSelectElement>("Track by").value).toBe("volumes");
        expect(visible("Number of volumes")).toBe(false);
    });

    it("asks for the count when a chapter comic switches to volumes", () => {
        const { visible, pick } = edit();
        pick("Track by", "volumes");
        expect(visible("Number of volumes")).toBe(true);
    });

    it("has Cancel, and a taken name asks with the Save wording", async () => {
        const onCancel = vi.fn();
        const { host, save, onSubmit } = edit({}, { onCancel, nameTaken: () => true });
        await save("Save changes");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(host.querySelector(".hoard-duplicate")?.textContent).toContain('"Solo Leveling" already exists. Save anyway?');
        Array.from(host.querySelectorAll<HTMLElement>(".modal-button-container button")).find((b) => b.textContent === "Cancel")?.click();
        expect(onCancel).toHaveBeenCalled();
    });
});

describe("mountComicForm: totals lock", () => {
    const LABEL = "Keep volumes and chapters as they are";
    const flip = (el: HTMLInputElement, on: boolean): void => {
        el.checked = on;
        el.dispatchEvent(new Event("change"));
    };
    const rule = (d: ComicDraft): boolean => d.totalChapters < 100;

    it("shows no toggle when adding without a rule, and always when editing", () => {
        expect(mount().labels()).not.toContain(LABEL);
        expect(mount({ purpose: "edit", initial: draftOf(fakeComic()) }).labels()).toContain(LABEL);
        expect(mount({ lockRule: rule }).labels()).toContain(LABEL);
    });

    it("starts at the entry's value when editing", () => {
        const { field } = mount({ purpose: "edit", initial: draftOf(fakeComic({ totalsLocked: true })) });
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
    });

    it("switches on live when the draft starts to deviate, and saves it", async () => {
        const { field, type, save, submitted } = mount({ lockRule: rule, initial: { ...blankDraft(""), name: "X", totalChapters: 120 } });
        expect(field<HTMLInputElement>(LABEL).checked).toBe(false);
        type("Total chapters", "80");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
        await save("Add to hoard");
        expect(submitted().totalsLocked).toBe(true);
    });

    it("switches back off when a passing keystroke deviated and the final value does not", async () => {
        const { field, type, save, submitted } = mount({ lockRule: (d) => d.totalChapters < 120, initial: { ...blankDraft(""), name: "X", totalChapters: 120 } });
        type("Total chapters", "12");
        type("Total chapters", "125");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(false);
        await save("Add to hoard");
        expect(submitted().totalsLocked).toBe(false);
    });

    it("does not switch on again after a manual off until the deviation went away and came back", () => {
        const { field, type } = mount({ lockRule: rule, initial: { ...blankDraft(""), totalChapters: 120 } });
        const toggle = field<HTMLInputElement>(LABEL);
        type("Total chapters", "80");
        flip(toggle, false);
        type("Total chapters", "70");
        expect(toggle.checked).toBe(false);
        type("Total chapters", "120");
        type("Total chapters", "60");
        expect(toggle.checked).toBe(true);
    });

    it("reacts to mode and volume count too", () => {
        const volRule = (d: ComicDraft): boolean => d.mode === "volumes" && d.volumeCount < 5;
        const { field, type, pick } = mount({ lockRule: volRule, initial: { ...blankDraft(""), volumeCount: 3 } });
        pick("Track by", "volumes");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
        flip(field<HTMLInputElement>(LABEL), false);
        type("Number of volumes", "9");
        type("Number of volumes", "2");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
    });
});
