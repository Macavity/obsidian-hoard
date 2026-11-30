import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import { ApiError } from "../../../shared/api/apiError";
import type { BookDetails, BookHit } from "../../../shared/api/bookTypes";
import { FAILED, found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { apiErrorMessage } from "../../../shared/i18n/apiErrorText";
import type { AddDone, AddFormContext, AddHit, AddProvider } from "../../add/exports";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import type { BookLinkResult } from "../services/BookGateway";
import { createBooksAddProvider } from "./booksAddProvider";

const NOW = new Date(2026, 10, 26, 10, 0);
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [] };

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

const hit = (part: Partial<BookHit> = {}): BookHit => ({ openLibraryId: "OL1W", title: "Dune", authors: [], year: "", coverUrl: "", isbns: [], pages: 0, ...part });
const details = (part: Partial<BookDetails> = {}): BookDetails => ({ ...hit(), url: "https://openlibrary.org/works/OL1W", ...part });

interface Mount {
    library?: BookEntry[];
    hits?: BookHit[];
    searchError?: unknown;
    details?: LookupResult<BookDetails>;
    link?: BookLinkResult;
    created?: string | null;
    adoptError?: boolean;
}

function mountProvider(m: Mount = {}) {
    const library = m.library ?? [];
    const gateway = {
        search: vi.fn(() => (m.searchError ? Promise.reject(m.searchError as Error) : Promise.resolve(m.hits ?? []))),
        details: vi.fn(() => Promise.resolve(m.details ?? NOT_FOUND)),
        resolveLink: vi.fn(() => Promise.resolve<BookLinkResult>(m.link ?? NOT_FOUND)),
    };
    const refresh = { adopt: vi.fn(() => (m.adoptError ? Promise.reject(new Error("cache")) : Promise.resolve())) };
    const writer = {
        create: vi.fn((e: BookEntry) => Promise.resolve<string | null>(m.created === undefined ? e.id : m.created)),
        nameTaken: () => false,
    };
    const done = vi.fn((_r: AddDone) => undefined);
    const provider = createBooksAddProvider({ entries: { list: () => library }, writer, settings: { get: () => SETTINGS }, sources: { gateway, refresh }, isPhone: () => false, now: () => NOW });
    return { provider, gateway, refresh, writer, done };
}

async function renderHitForm(provider: AddProvider, picked: AddHit, done: (r: AddDone) => void = () => undefined): Promise<HTMLElement> {
    const host = document.body.createDiv();
    provider.renderForm(host, { kind: "book", hit: picked, query: "", back: () => undefined, done });
    await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
    return host;
}

describe("createBooksAddProvider", () => {
    it("offers the kind book", () => {
        expect(mountProvider().provider.kinds).toEqual(["book"]);
    });

    it("adds by hand as Plan to read from the search text and reports the new id", async () => {
        const { provider, writer, done } = mountProvider();
        const host = document.body.createDiv();
        const ctx: AddFormContext = { kind: "book", hit: null, query: "Dune", back: vi.fn(), done };
        provider.renderForm(host, ctx);
        const d = formDriver(host);
        expect(d.field<HTMLInputElement>("Title").value).toBe("Dune");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Books/Dune", status: "Plan to read", dateAdded: NOW.toISOString() }));
        expect(done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
        expect(Notice.shown).toContain('"Dune" added to Hoard.');
    });

    it("stays open and reports nothing when the note was not created", async () => {
        const { provider, done } = mountProvider({ created: null });
        const host = document.body.createDiv();
        provider.renderForm(host, { kind: "book", hit: null, query: "Dune", back: vi.fn(), done });
        await formDriver(host).submit();
        expect(done).not.toHaveBeenCalled();
        expect(host.querySelector(".hoard-form")).not.toBeNull();
        expect(Notice.shown).toEqual([]);
    });

    it("lists hits with author and year, and flags one whose ISBN is in the library", async () => {
        const { provider } = mountProvider({
            library: [fakeBook({ name: "Other", isbn: "9780441172719" })],
            hits: [hit({ title: "Dune", authors: ["Herbert", "B", "C"], year: "1965", coverUrl: "https://c/d.jpg", isbns: ["9780441172719"] }), hit({ openLibraryId: "OL2W", title: "Emma" })],
        });
        const res = await provider.search("book", "dune");
        expect(res.hits).toEqual([
            { kind: "book", id: "OL1W", title: "Dune", meta: "Herbert, B · 1965", thumbUrl: "https://c/d.jpg", inLibrary: true },
            { kind: "book", id: "OL2W", title: "Emma", meta: "", inLibrary: false },
        ]);
    });

    it("reports an outage naming Open Library, whatever the error was", async () => {
        for (const searchError of [new Error("boom"), new ApiError("openlibrary", "server", "500", { status: 500 })]) {
            const { provider } = mountProvider({ searchError });
            const error = await provider.search("book", "dune").then(() => null, (e: unknown) => e);
            expect(error).toBeInstanceOf(ApiError);
            expect(apiErrorMessage(error)).toContain("Open Library");
        }
    });

    it("fetches the details after a hit, prefills the form, saves without the source's author and adopts the answer", async () => {
        const { provider, gateway, writer, refresh, done } = mountProvider({
            hits: [hit({ authors: ["Frank Herbert"], pages: 400 })],
            details: found(details({ authors: ["Frank Herbert"], pages: 412, coverUrl: "https://c/d.jpg" })),
        });
        const { hits } = await provider.search("book", "dune");
        const form = await renderHitForm(provider, hits[0]!, done);
        expect(gateway.details).toHaveBeenCalledWith("OL1W");
        const d = formDriver(form);
        expect(d.field<HTMLInputElement>("Total pages").value).toBe("412");
        expect(form.querySelector(".hoard-chips__chip-text")?.textContent).toBe("Frank Herbert");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ name: "Dune", openLibraryId: "OL1W", totalPages: 412, cover: "https://c/d.jpg", author: [] }));
        expect(refresh.adopt).toHaveBeenCalledWith("Books/Dune", expect.objectContaining({ pages: 412 }));
        expect(done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
    });

    it("starts from the hit alone when the details fail, and adopts nothing", async () => {
        const { provider, refresh } = mountProvider({ hits: [hit({ pages: 300 })], details: FAILED });
        const { hits } = await provider.search("book", "dune");
        const form = await renderHitForm(provider, hits[0]!);
        expect(formDriver(form).field<HTMLInputElement>("Total pages").value).toBe("300");
        await formDriver(form).submit();
        expect(refresh.adopt).not.toHaveBeenCalled();
    });

    it("only logs a failing adopt and still closes the dialog", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const { provider, done } = mountProvider({ hits: [hit()], details: found(details()), adoptError: true });
        const { hits } = await provider.search("book", "dune");
        await formDriver(await renderHitForm(provider, hits[0]!, done)).submit();
        expect(log).toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith({ kind: "book", id: "Books/Dune" });
        log.mockRestore();
    });

    it("falls back to a hand form for a hit it does not know", () => {
        const { provider } = mountProvider();
        const host = document.body.createDiv();
        provider.renderForm(host, { kind: "book", hit: { kind: "book", id: "OL9W", title: "Z", meta: "", inLibrary: false }, query: "", back: vi.fn(), done: vi.fn() });
        expect(host.querySelector(".hoard-form")).not.toBeNull();
    });
});

describe("createBooksAddProvider totals lock", () => {
    const LABEL = "Keep the page total as it is";

    async function form(pages: number) {
        const ctx = mountProvider({ hits: [hit()], details: found(details({ pages })) });
        const { hits } = await ctx.provider.search("book", "dune");
        const el = await renderHitForm(ctx.provider, hits[0]!);
        return { ...ctx, el, d: formDriver(el) };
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

describe("createBooksAddProvider: links", () => {
    it("turns a resolved link into a hit whose form needs no second request", async () => {
        const { provider, gateway } = mountProvider({ link: found(details({ title: "Dune", pages: 500 })) });
        const resolved = await provider.resolveUrl!("https://openlibrary.org/works/OL1W");
        expect(resolved).toMatchObject({ id: "OL1W", title: "Dune" });
        const form = await renderHitForm(provider, resolved as AddHit);
        expect(formDriver(form).field<HTMLInputElement>("Total pages").value).toBe("500");
        expect(gateway.details).not.toHaveBeenCalled();
    });

    it("answers an edition link with the work-link message", async () => {
        const { provider } = mountProvider({ link: { status: "edition" } });
        expect(await provider.resolveUrl!("https://openlibrary.org/books/OL1M")).toEqual({ message: "Paste the link of the work (…/works/…), not of an edition." });
    });

    it("names why a link cannot be resolved, and asks nothing for text that is no link or ISBN", async () => {
        const reasons: [BookLinkResult, RegExp][] = [
            [NOT_FOUND, /Nothing was found/],
            [FAILED, /could not be looked up/],
        ];
        for (const [link, message] of reasons) {
            const { provider } = mountProvider({ link });
            const result = await provider.resolveUrl!("9780441172719");
            expect(result && "message" in result ? result.message : "").toMatch(message);
        }
        const { provider, gateway } = mountProvider();
        expect(await provider.resolveUrl!("dune")).toBeNull();
        expect(await provider.resolveUrl!("https://example.com/works/OL1W")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });
});
