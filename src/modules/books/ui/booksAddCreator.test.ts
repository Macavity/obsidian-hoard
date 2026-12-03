import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { FAILED, found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { AddDone, AddFormContext, AddHit } from "../../add/exports";
import type { BookEntry } from "../domain/model";
import type { BookSourceData } from "../domain/sourceData";
import { dataOf, type BookPayload } from "./booksAddFinder";
import { createBooksAddCreator } from "./booksAddCreator";

const NOW = new Date(2026, 10, 26, 10, 0);
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [] };

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

const hit = (part: Partial<BookHit> = {}): BookHit => ({ openLibraryId: "OL1W", title: "Dune", authors: [], year: "", coverUrl: "", isbns: [], pages: 0, ...part });
const details = (part: Partial<BookDetails> = {}): BookDetails => ({ ...hit(), url: "https://openlibrary.org/works/OL1W", ...part });
const addHit = (payload: BookPayload, inLibrary = false): AddHit<BookPayload> => ({ kind: "book", title: payload.hit.title, meta: "", inLibrary, payload });

interface Mount {
    details?: LookupResult<BookDetails>;
    created?: string | null;
    adoptError?: boolean;
}

function mountCreator(m: Mount = {}) {
    const gateway = { details: vi.fn(() => Promise.resolve(m.details ?? NOT_FOUND)) };
    const refresh = { adopt: vi.fn(() => (m.adoptError ? Promise.reject(new Error("cache")) : Promise.resolve())) };
    const writer = {
        create: vi.fn((e: BookEntry) => Promise.resolve<string | null>(m.created === undefined ? e.id : m.created)),
        nameTaken: () => false,
    };
    const done = vi.fn((_r: AddDone) => undefined);
    const creator = createBooksAddCreator({ entries: { list: () => [] }, writer, settings: { get: () => SETTINGS }, gateway, refresh, isPhone: () => false, now: () => NOW });
    const ctx: AddFormContext = { kind: "book", query: "Dune", back: vi.fn(), done };
    return { creator, gateway, refresh, writer, done, ctx };
}

async function renderHitForm(m: ReturnType<typeof mountCreator>, payload: BookPayload, inLibrary = false): Promise<HTMLElement> {
    const host = document.body.createDiv();
    m.creator.hitForm(host, addHit(payload, inLibrary), m.ctx);
    await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
    return host;
}

describe("createBooksAddCreator", () => {
    it("adds by hand as Plan to read from the search text and reports the new id", async () => {
        const { creator, writer, done, ctx } = mountCreator();
        const host = document.body.createDiv();
        creator.handForm(host, ctx);
        const d = formDriver(host);
        expect(d.field<HTMLInputElement>("Title").value).toBe("Dune");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Books/Dune", status: "Plan to read", dateAdded: NOW.toISOString() }));
        expect(done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
        expect(Notice.shown).toContain('"Dune" added to Hoard.');
    });

    it("stays open and reports nothing when the note was not created", async () => {
        const { creator, done, ctx } = mountCreator({ created: null });
        const host = document.body.createDiv();
        creator.handForm(host, ctx);
        await formDriver(host).submit();
        expect(done).not.toHaveBeenCalled();
        expect(host.querySelector(".hoard-form")).not.toBeNull();
        expect(Notice.shown).toEqual([]);
    });

    it("shows the hint for a hit that is in the library, and none otherwise", async () => {
        const m = mountCreator();
        expect((await renderHitForm(m, { hit: hit() }, true)).querySelector(".hoard-add-hint")).not.toBeNull();
        expect((await renderHitForm(m, { hit: hit() })).querySelector(".hoard-add-hint")).toBeNull();
    });

    it("fetches the details after a hit, prefills the form, saves without the source's author and adopts the answer", async () => {
        const m = mountCreator({ details: found(details({ authors: ["Frank Herbert"], pages: 412, coverUrl: "https://c/d.jpg" })) });
        const form = await renderHitForm(m, { hit: hit({ authors: ["Frank Herbert"], pages: 400 }) });
        expect(m.gateway.details).toHaveBeenCalledWith("OL1W");
        const d = formDriver(form);
        expect(d.field<HTMLInputElement>("Total pages").value).toBe("412");
        expect(form.querySelector(".hoard-chips__chip-text")?.textContent).toBe("Frank Herbert");
        await d.submit();
        expect(m.writer.create).toHaveBeenCalledWith(expect.objectContaining({ name: "Dune", openLibraryId: "OL1W", totalPages: 412, cover: "https://c/d.jpg", author: [] }));
        expect(m.refresh.adopt).toHaveBeenCalledWith("Books/Dune", expect.objectContaining({ pages: 412 }));
        expect(m.done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
    });

    it("starts from the hit alone when the details fail, and adopts nothing", async () => {
        const m = mountCreator({ details: FAILED });
        const form = await renderHitForm(m, { hit: hit({ pages: 300 }) });
        expect(formDriver(form).field<HTMLInputElement>("Total pages").value).toBe("300");
        await formDriver(form).submit();
        expect(m.refresh.adopt).not.toHaveBeenCalled();
    });

    it("only logs a failing adopt and still closes the dialog", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const m = mountCreator({ details: found(details()), adoptError: true });
        await formDriver(await renderHitForm(m, { hit: hit() })).submit();
        expect(log).toHaveBeenCalled();
        expect(m.done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
        log.mockRestore();
    });

    it("asks no details for a hit whose payload already carries the answer", async () => {
        const data: BookSourceData = dataOf(details({ pages: 500 }));
        const m = mountCreator();
        const form = await renderHitForm(m, { hit: hit(), data });
        expect(formDriver(form).field<HTMLInputElement>("Total pages").value).toBe("500");
        expect(m.gateway.details).not.toHaveBeenCalled();
    });
});

describe("createBooksAddCreator totals lock", () => {
    const LABEL = "Keep the page total as it is";

    async function form(pages: number) {
        const m = mountCreator({ details: found(details({ pages })) });
        const el = await renderHitForm(m, { hit: hit() });
        return { ...m, el, d: formDriver(el) };
    }

    it("offers the toggle when Open Library knows the page total and locks when the user goes below it", async () => {
        const { d, writer } = await form(412);
        expect(d.field<HTMLInputElement>(LABEL).checked).toBe(false);
        d.type("Total pages", "300");
        expect(d.field<HTMLInputElement>(LABEL).checked).toBe(true);
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ totalPages: 300, totalsLocked: true }));
    });

    it("stays unlocked when the user keeps the page total", async () => {
        const { d, writer } = await form(412);
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ totalPages: 412, totalsLocked: false }));
    });

    it("shows no toggle when Open Library knows no page total", async () => {
        const { el } = await form(0);
        expect(el.querySelector(`[aria-label="${LABEL}"]`)).toBeNull();
    });
});
