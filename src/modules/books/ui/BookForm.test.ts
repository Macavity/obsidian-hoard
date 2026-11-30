import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import { draftOf } from "../domain/bookEdit";
import { fakeBook } from "../domain/entryFakes";
import { blankDraft, type BookDraft } from "../domain/newBook";
import { type BookFormOptions, type BookFormSettings, mountBookForm } from "./BookForm";

const SETTINGS: BookFormSettings = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso", readPlatforms: [{ name: "Kindle", color: "#abc" }] };

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

function mount(opts: Partial<BookFormOptions> = {}) {
    const host = document.body.createDiv();
    const onSubmit = vi.fn((_draft: BookDraft) => Promise.resolve());
    mountBookForm(host, { settings: SETTINGS, phone: false, purpose: "add", initial: blankDraft(""), nameTaken: () => false, categories: () => [], authors: () => [], onSubmit, ...opts });
    const d = formDriver(host);
    const submitted = (): BookDraft => {
        const call = onSubmit.mock.calls.at(-1);
        if (!call) throw new Error("nothing submitted");
        return call[0];
    };
    const labels = (): (string | null)[] =>
        Array.from(host.querySelectorAll("[aria-label]"))
            .map((f) => f.getAttribute("aria-label"))
            .filter((l) => !l?.endsWith("star") && !l?.endsWith("stars"));
    const save = async (label: string): Promise<void> => {
        d.button(label).click();
        await vi.waitFor(() => expect(d.button(label).disabled).toBe(false));
    };
    return { host, onSubmit, submitted, labels, save, ...d };
}

describe("mountBookForm: adding", () => {
    it("shows the fields without the Open Library id, starting on Plan to read without To be released", () => {
        const { labels, field } = mount();
        expect(labels()).toEqual(["Title", "Author", "Category", "Platform", "Status", "Pages read", "Total pages", "ISBN", "Cover URL", "External link", "Date started", "Release date"]);
        expect(field<HTMLSelectElement>("Status").value).toBe("Plan to read");
        expect(Array.from(field<HTMLSelectElement>("Status").options).map((o) => o.value)).toEqual(["Reading", "Plan to read", "Completed", "Dropped"]);
    });

    it("hands on every field, trimmed, with the ISBN as digits", async () => {
        const { type, pick, save, submitted } = mount();
        type("Title", "  Dune ");
        type("Pages read", "12");
        type("Total pages", "412");
        type("ISBN", "978-0-441-17271-9");
        type("Cover URL", " https://c/d.jpg ");
        pick("Status", "Reading");
        await save("Add to hoard");
        expect(submitted()).toMatchObject({ name: "Dune", pagesRead: 12, totalPages: 412, isbn: "9780441172719", cover: "https://c/d.jpg", status: "Reading" });
    });

    it("shows a hint for an invalid ISBN, saves nothing, and clears the hint on typing", async () => {
        const { type, save, onSubmit, host } = mount();
        type("Title", "Dune");
        type("ISBN", "9780441172710");
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(host.textContent).toContain("Not a valid ISBN");
        type("ISBN", "9780441172719");
        expect(host.textContent).not.toContain("Not a valid ISBN");
        await save("Add to hoard");
        expect(onSubmit).toHaveBeenCalled();
    });

    it("refuses a link or other text in the ISBN field", async () => {
        const { type, save, onSubmit } = mount();
        type("Title", "Dune");
        type("ISBN", "https://openlibrary.org/works/OL1W");
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("refuses an empty title with a notice", async () => {
        const { save, onSubmit } = mount();
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(Notice.shown).toContain("Please enter a title name.");
    });

    it("asks once for a name that is taken, and Continue saves", async () => {
        const { host, type, save, onSubmit } = mount({ nameTaken: () => true });
        type("Title", "Dune");
        await save("Add to hoard");
        expect(onSubmit).not.toHaveBeenCalled();
        host.querySelector<HTMLElement>(".hoard-duplicate .mod-cta")?.click();
        await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    });

    it("withdraws the warning when the title changes", async () => {
        const { host, type, save } = mount({ nameTaken: () => true });
        type("Title", "Dune");
        await save("Add to hoard");
        type("Title", "Dune 2");
        expect(host.querySelector(".hoard-duplicate")).toBeNull();
    });

    it("stacks the rows on the phone", () => {
        expect(mount({ phone: true }).host.querySelector(".hoard-form--phone")).not.toBeNull();
    });
});

describe("mountBookForm: editing", () => {
    const edit = (part = {}, opts: Partial<BookFormOptions> = {}) => mount({ purpose: "edit", initial: draftOf(fakeBook({ openLibraryId: "OL1W", ...part })), onCancel: vi.fn(), ...opts });

    it("shows the Open Library id, last", () => {
        const { field, labels } = edit({ pagesRead: 3, totalPages: 9 });
        expect(field<HTMLInputElement>("Open Library ID").value).toBe("OL1W");
        expect(field<HTMLInputElement>("Pages read").value).toBe("3");
        expect(labels().at(-1)).toBe("Open Library ID");
    });

    it("hands on the draft it started with when nothing changed", async () => {
        const entry = fakeBook({ status: "Reading", pagesRead: 3, author: ["A"], isbn: "9780441172719" });
        const { save, submitted } = mount({ purpose: "edit", initial: draftOf(entry), onCancel: vi.fn() });
        await save("Save changes");
        expect(submitted()).toEqual(draftOf(entry));
    });

    it("trims the id", async () => {
        const { type, save, submitted } = edit();
        type("Open Library ID", " OL2W ");
        await save("Save changes");
        expect(submitted().openLibraryId).toBe("OL2W");
    });

    it("stores a work id uppercase and takes the id from a work link", async () => {
        const a = edit();
        a.type("Open Library ID", "ol123w");
        await a.save("Save changes");
        expect(a.submitted().openLibraryId).toBe("OL123W");
        document.body.empty();
        const b = edit();
        b.type("Open Library ID", "https://openlibrary.org/works/OL5W/Dune");
        await b.save("Save changes");
        expect(b.submitted().openLibraryId).toBe("OL5W");
    });

    it("refuses an invalid Open Library id with a hint and clears the hint on typing", async () => {
        const { host, type, save, onSubmit } = edit();
        type("Open Library ID", "/works/OL123W");
        await save("Save changes");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(host.textContent).toContain("Not a valid Open Library work id (OL…W)");
        type("Open Library ID", "OL123W");
        expect(host.textContent).not.toContain("Not a valid Open Library work id");
        await save("Save changes");
        expect(onSubmit).toHaveBeenCalled();
    });

    it("keeps an unchanged invalid ISBN or id from the note when something else is edited", async () => {
        const { type, save, submitted } = edit({ isbn: "123", openLibraryId: "junk" });
        type("Title", "Dune 2");
        await save("Save changes");
        expect(submitted()).toMatchObject({ name: "Dune 2", isbn: "123", openLibraryId: "junk" });
    });

    it("keeps a status that cannot be picked, such as To be released", () => {
        const { field } = edit({ status: "To be released" });
        expect(field<HTMLSelectElement>("Status").value).toBe("To be released");
    });

    it("has Cancel, and a taken name asks with the Save wording", async () => {
        const onCancel = vi.fn();
        const { host, save, onSubmit } = edit({}, { onCancel, nameTaken: () => true });
        await save("Save changes");
        expect(onSubmit).not.toHaveBeenCalled();
        expect(host.querySelector(".hoard-duplicate")?.textContent).toContain('"Dune" already exists. Save anyway?');
        Array.from(host.querySelectorAll<HTMLElement>(".modal-button-container button")).find((b) => b.textContent === "Cancel")?.click();
        expect(onCancel).toHaveBeenCalled();
    });
});

describe("mountBookForm: totals lock", () => {
    const LABEL = "Keep the page total as it is";
    const rule = (d: BookDraft): boolean => d.totalPages < 400;

    it("shows no toggle when adding without a rule, and always when editing", () => {
        expect(mount().labels()).not.toContain(LABEL);
        expect(mount({ purpose: "edit", initial: draftOf(fakeBook()) }).labels()).toContain(LABEL);
        expect(mount({ lockRule: rule }).labels()).toContain(LABEL);
    });

    it("starts at the entry's value when editing", () => {
        const { field } = mount({ purpose: "edit", initial: draftOf(fakeBook({ totalsLocked: true })) });
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
    });

    it("switches on live when the page total goes below the source, back off when it no longer does, and saves it", async () => {
        const { field, type, save, submitted } = mount({ lockRule: rule, initial: { ...blankDraft(""), name: "X", totalPages: 400 } });
        expect(field<HTMLInputElement>(LABEL).checked).toBe(false);
        type("Total pages", "40");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(true);
        type("Total pages", "410");
        expect(field<HTMLInputElement>(LABEL).checked).toBe(false);
        type("Total pages", "300");
        await save("Add to hoard");
        expect(submitted().totalsLocked).toBe(true);
    });
});
