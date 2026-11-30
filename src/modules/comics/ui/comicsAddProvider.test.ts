import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import type { ComicDetails, ComicHit, ComicSource } from "../../../shared/api/comicTypes";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { AddDone, AddFormContext, AddHit, AddProvider } from "../../add/exports";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { emptyComicSourceData, type ComicSourceData } from "../domain/sourceData";
import { DEFAULT_KIND_MAP } from "../domain/sourceKind";
import type { ComicAnswer, ComicLinkResult } from "../services/ComicGateway";
import { type ComicAddSources, createComicsAddProvider } from "./comicsAddProvider";

const NOW = new Date(2026, 10, 26, 10, 0);
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [], sourceKindCategories: DEFAULT_KIND_MAP };
const NO_SOURCES: ComicAddSources = {
    gateway: { search: () => Promise.resolve({ hits: [], skipped: [] }), details: () => Promise.resolve(NOT_FOUND), resolveLink: () => Promise.resolve(NOT_FOUND) },
    refresh: { adopt: () => Promise.resolve() },
};

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

function setup(opts: { entries?: ComicEntry[]; created?: string | null } = {}) {
    const entries = opts.entries ?? [];
    const writer = {
        create: vi.fn((e: ComicEntry): Promise<string | null> => Promise.resolve(opts.created === undefined ? e.id : opts.created)),
        nameTaken: vi.fn((name: string) => entries.some((e) => e.name.toLowerCase() === name.toLowerCase())),
    };
    const done = vi.fn((_r: AddDone) => undefined);
    const provider = createComicsAddProvider({ entries: { list: () => entries }, writer, settings: { get: () => SETTINGS }, sources: NO_SOURCES, isPhone: () => false, now: () => NOW });
    const renderHandForm = (query = ""): HTMLElement => {
        const host = document.body.createDiv();
        const ctx: AddFormContext = { kind: "comic", hit: null, query, back: vi.fn(), done };
        provider.renderForm(host, ctx);
        return host;
    };
    return { provider, writer, done, renderHandForm };
}

/** Clicks "Add to hoard" and waits until the save is done. */
const submit = (form: HTMLElement): Promise<void> => formDriver(form).submit();

describe("createComicsAddProvider", () => {
    it("offers the kind comic", () => {
        expect(setup().provider.kinds).toEqual(["comic"]);
    });

    it("starts the form with the search text as the title", () => {
        const { renderHandForm } = setup();
        expect(formDriver(renderHandForm("Tower")).field<HTMLInputElement>("Title").value).toBe("Tower");
    });

    it("adds by hand as Plan to read and reports the new id", async () => {
        const { writer, done, renderHandForm } = setup();
        const form = renderHandForm();
        const d = formDriver(form);
        d.type("Title", "Tower");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Comics/Tower", name: "Tower", status: "Plan to read", dateAdded: NOW.toISOString() }));
        expect(done).toHaveBeenCalledWith({ kind: "comic", id: "Comics/Tower" });
        expect(Notice.shown).toContain('"Tower" added to Hoard.');
    });

    it("warns about a taken name, and Continue adds it anyway", async () => {
        const { writer, done, renderHandForm } = setup({ entries: [fakeComic({ name: "Solo" })] });
        const form = renderHandForm("Solo");
        await submit(form);
        expect(form.querySelector(".hoard-duplicate")).not.toBeNull();
        expect(writer.create).not.toHaveBeenCalled();
        form.querySelector<HTMLElement>(".hoard-duplicate .mod-cta")?.click();
        await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ kind: "comic", id: "Comics/Solo" }));
    });

    it("saves a volume comic with its volumes and a future release date as To be released", async () => {
        const { writer, renderHandForm } = setup();
        const form = renderHandForm("Berserk");
        const d = formDriver(form);
        d.pick("Track by", "volumes");
        d.type("Number of volumes", "3");
        d.date("Release date", "2027-01-01");
        await d.submit();
        const created = writer.create.mock.calls[0]?.[0];
        expect(created?.volumes.map((v) => v.name)).toEqual(["Volume 1", "Volume 2", "Volume 3"]);
        expect(created).toMatchObject({ status: "To be released", releaseDate: "2027-01-01" });
    });

    it("stays open and reports nothing when the note was not created", async () => {
        const { done, renderHandForm } = setup({ created: null });
        const form = renderHandForm("Tower");
        await submit(form);
        expect(done).not.toHaveBeenCalled();
        expect(form.querySelector(".hoard-form")).not.toBeNull();
        expect(Notice.shown).toEqual([]);
    });
});

function hit(source: ComicSource, part: Partial<ComicHit> = {}): ComicHit {
    return { source, malId: 0, comicVineId: 0, wikidataId: "", title: "Solo Leveling", authors: [], year: "", coverUrl: "", kind: "", ...part };
}

function details(source: ComicSource, part: Partial<ComicDetails> = {}): ComicDetails {
    return { ...hit(source), url: "", releaseDate: "", totalChapters: 0, totalVolumes: 0, publisher: "", ...part };
}

const answer = (part: Partial<ComicSourceData>): LookupResult<ComicAnswer> => found({ ...emptyComicSourceData(), ...part, failed: [] });

interface Mount {
    library?: ComicEntry[];
    mapping?: Record<string, string>;
    hits?: ComicHit[];
    skipped?: ComicSource[];
    details?: LookupResult<ComicAnswer>;
    link?: ComicLinkResult;
}

function mountProvider(m: Mount = {}) {
    const library = m.library ?? [];
    const gateway = {
        search: vi.fn(() => Promise.resolve({ hits: m.hits ?? [], skipped: m.skipped ?? [] })),
        details: vi.fn(() => Promise.resolve(m.details ?? NOT_FOUND)),
        resolveLink: vi.fn(() => Promise.resolve(m.link ?? NOT_FOUND)),
    };
    const refresh = { adopt: vi.fn(() => Promise.resolve()) };
    const writer = { create: vi.fn((e: ComicEntry) => Promise.resolve<string | null>(e.id)), nameTaken: () => false };
    const settings = { ...SETTINGS, sourceKindCategories: { ...DEFAULT_KIND_MAP, ...m.mapping } };
    const done = vi.fn((_r: AddDone) => undefined);
    const provider = createComicsAddProvider({ entries: { list: () => library }, writer, settings: { get: () => settings }, sources: { gateway, refresh }, isPhone: () => false, now: () => NOW });
    return { provider, gateway, refresh, writer, done };
}

/** Step 2 for a hit; resolves once the form is there. */
async function renderHitForm(provider: AddProvider, picked: AddHit, done: (r: AddDone) => void = () => undefined): Promise<HTMLElement> {
    const host = document.body.createDiv();
    provider.renderForm(host, { kind: "comic", hit: picked, query: "", back: () => undefined, done });
    await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
    return host;
}

const categoryChips = (form: HTMLElement): string[] => {
    const row = Array.from(form.querySelectorAll(".hoard-chips")).find((box) => box.querySelector("input")?.getAttribute("aria-label") === "Category");
    return Array.from(row?.querySelectorAll(".hoard-chips__chip-text") ?? []).map((c) => c.textContent ?? "");
};

describe("createComicsAddProvider with sources", () => {
    it("prefills the category from the source kind and marks a hit already in the library", async () => {
        const { provider } = mountProvider({ library: [fakeComic({ malId: 1 })], mapping: { Manhwa: "Webtoon" }, hits: [hit("tenrai", { malId: 1, kind: "Manhwa" })] });
        const { hits } = await provider.search("comic", "solo");
        expect(hits[0]?.inLibrary).toBe(true);
        expect(categoryChips(await renderHitForm(provider, hits[0]!))).toEqual(["Webtoon"]);
    });

    it("lists hits with author, year and source, knows a comic by title, and names a skipped source", async () => {
        const { provider } = mountProvider({
            library: [fakeComic({ name: "Saga" })],
            hits: [hit("comicvine", { comicVineId: 2, title: "Saga", authors: ["Vaughan", "Staples", "Third"], year: "2012", coverUrl: "https://c/s.jpg" }), hit("wikidata", { wikidataId: "Q9", title: "Other" })],
            skipped: ["comicvine"],
        });
        const res = await provider.search("comic", "saga");
        expect(res.hits).toEqual([
            { kind: "comic", id: "comicvine:2", title: "Saga", meta: "Vaughan, Staples · 2012 · Comic Vine", thumbUrl: "https://c/s.jpg", inLibrary: true },
            { kind: "comic", id: "wikidata:Q9", title: "Other", meta: "Wikidata", inLibrary: false },
        ]);
        expect(res.note).toBe("No results from Comic Vine; these come from the other sources.");
    });

    it("fetches the details after a hit, prefills the form and adopts the answer after saving", async () => {
        const { provider, gateway, writer, refresh, done } = mountProvider({
            hits: [hit("tenrai", { malId: 7, title: "Berserk", authors: ["Miura"], kind: "Manga" })],
            details: answer({ author: ["Kentaro Miura"], totalChapters: 380, coverUrl: "https://c/b.jpg", releaseDate: "1989-08-25", url: "https://myanimelist.net/manga/2" }),
        });
        const { hits } = await provider.search("comic", "berserk");
        const form = await renderHitForm(provider, hits[0]!, done);
        expect(gateway.details).toHaveBeenCalledWith({ malId: 7, comicVineId: 0, wikidataId: "" });
        const d = formDriver(form);
        expect(d.field<HTMLInputElement>("Title").value).toBe("Berserk");
        expect(d.field<HTMLInputElement>("Total chapters").value).toBe("380");
        expect(form.querySelector(".hoard-chips__chip-text")?.textContent).toBe("Kentaro Miura");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ name: "Berserk", malId: 7, totalChapters: 380, cover: "https://c/b.jpg", author: [], category: ["Manga"] }));
        expect(refresh.adopt).toHaveBeenCalledWith("Comics/Berserk", expect.objectContaining({ totalChapters: 380 }));
        expect(done).toHaveBeenCalledWith({ kind: "comic", id: "Comics/Berserk" });
    });

    it("writes the author when the user changed it in step 2", async () => {
        const { provider, writer } = mountProvider({ hits: [hit("tenrai", { malId: 7, title: "Berserk" })], details: answer({ author: ["Kentaro Miura"] }) });
        const { hits } = await provider.search("comic", "berserk");
        const form = await renderHitForm(provider, hits[0]!);
        const input = formDriver(form).field<HTMLInputElement>("Author");
        input.value = "Miura Kentaro";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ author: ["Kentaro Miura", "Miura Kentaro"] }));
    });

    it("starts from the hit alone when the details fail, and adopts nothing", async () => {
        const { provider, refresh } = mountProvider({ hits: [hit("wikidata", { wikidataId: "Q3", title: "Tintin", authors: ["Hergé"], kind: "Comic" })], details: FAILED });
        const { hits } = await provider.search("comic", "tintin");
        const form = await renderHitForm(provider, hits[0]!);
        expect(categoryChips(form)).toEqual(["Comic"]);
        await formDriver(form).submit();
        expect(refresh.adopt).not.toHaveBeenCalled();
    });

    it("resolves a pasted link and says why when it cannot", async () => {
        const { provider } = mountProvider({ link: NOT_FOUND });
        expect(await provider.resolveUrl!("https://myanimelist.net/manga/1")).toEqual({ message: "Nothing was found for this link." });
        expect(await provider.resolveUrl!("solo leveling")).toBeNull();
    });

    it("names the reason of each link that cannot be resolved, and asks nothing for text that is no comic link", async () => {
        const reasons: [ComicLinkResult, RegExp][] = [
            [{ status: "nomal" }, /no MyAnimeList id/],
            [NO_KEY, /Comic Vine key/],
            [FAILED, /could not be looked up/],
        ];
        for (const [link, message] of reasons) {
            const { provider } = mountProvider({ link });
            const result = await provider.resolveUrl!("https://anilist.co/manga/5");
            expect(result && "message" in result ? result.message : "").toMatch(message);
        }
        const { provider, gateway } = mountProvider();
        expect(await provider.resolveUrl!("https://myanimelist.net/anime/1")).toBeNull();
        expect(gateway.resolveLink).not.toHaveBeenCalled();
    });

    it("turns a resolved link into a hit whose form needs no second request", async () => {
        const { provider, gateway } = mountProvider({ link: found(details("comicvine", { comicVineId: 4, title: "Saga", totalChapters: 66, kind: "Comic" })) });
        const resolved = await provider.resolveUrl!("https://comicvine.gamespot.com/saga/4050-4/");
        expect(resolved).toMatchObject({ id: "comicvine:4", title: "Saga" });
        const form = await renderHitForm(provider, resolved as AddHit);
        expect(formDriver(form).field<HTMLInputElement>("Total chapters").value).toBe("66");
        expect(gateway.details).not.toHaveBeenCalled();
    });
});

describe("createComicsAddProvider totals lock", () => {
    const LABEL = "Keep volumes and chapters as they are";

    async function form(data: Partial<ComicSourceData>) {
        const ctx = mountProvider({ hits: [hit("tenrai", { malId: 7, title: "Berserk" })], details: answer(data) });
        const { hits } = await ctx.provider.search("comic", "berserk");
        const el = await renderHitForm(ctx.provider, hits[0]!);
        return { ...ctx, el, d: formDriver(el) };
    }

    it("offers the toggle when the sources know totals and locks when the user goes below them", async () => {
        const { d, writer } = await form({ totalChapters: 380 });
        expect(d.field<HTMLInputElement>(LABEL).checked).toBe(false);
        d.type("Total chapters", "100");
        expect(d.field<HTMLInputElement>(LABEL).checked).toBe(true);
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ totalsLocked: true }));
    });

    it("stays unlocked when the user keeps the totals", async () => {
        const { d, writer } = await form({ totalChapters: 380 });
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ totalsLocked: false }));
    });

    it("shows no toggle when the sources know no totals", async () => {
        const { el } = await form({});
        expect(el.querySelector(`[aria-label="${LABEL}"]`)).toBeNull();
    });
});

