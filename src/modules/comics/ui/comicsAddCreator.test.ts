import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import type { ComicHit, ComicSource } from "../../../shared/api/comicTypes";
import { FAILED, found, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import type { AddDone, AddFormContext, AddHit } from "../../add/exports";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { emptyComicSourceData, type ComicSourceData } from "../domain/sourceData";
import { DEFAULT_KIND_MAP } from "../domain/sourceKind";
import type { ComicAnswer } from "../services/ComicGateway";
import { createComicsAddCreator } from "./comicsAddCreator";
import type { ComicPayload } from "./comicsAddFinder";

const NOW = new Date(2026, 10, 26, 10, 0);
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const, readPlatforms: [], sourceKindCategories: DEFAULT_KIND_MAP };

afterEach(() => {
    Notice.shown.length = 0;
    document.body.empty();
});

function hit(source: ComicSource, part: Partial<ComicHit> = {}): ComicHit {
    return { source, malId: 0, comicVineId: 0, wikidataId: "", title: "Solo Leveling", authors: [], year: "", coverUrl: "", kind: "", ...part };
}

const addHit = (payload: ComicPayload, inLibrary = false): AddHit<ComicPayload> => ({ kind: "comic", title: payload.hit.title, meta: "", inLibrary, payload });

const answer = (part: Partial<ComicSourceData>): LookupResult<ComicAnswer> => found({ ...emptyComicSourceData(), ...part, failed: [] });

interface Setup {
    entries?: ComicEntry[];
    created?: string | null;
    mapping?: Record<string, string>;
    details?: LookupResult<ComicAnswer>;
}

function setup(opts: Setup = {}) {
    const entries = opts.entries ?? [];
    const writer = {
        create: vi.fn((e: ComicEntry): Promise<string | null> => Promise.resolve(opts.created === undefined ? e.id : opts.created)),
        nameTaken: vi.fn((name: string) => entries.some((e) => e.name.toLowerCase() === name.toLowerCase())),
    };
    const gateway = { details: vi.fn((_ids: { malId: number; comicVineId: number; wikidataId: string }) => Promise.resolve(opts.details ?? NOT_FOUND)) };
    const refresh = { adopt: vi.fn((_id: string, _data: ComicSourceData) => Promise.resolve()) };
    const settings = { ...SETTINGS, sourceKindCategories: { ...DEFAULT_KIND_MAP, ...opts.mapping } };
    const done = vi.fn((_r: AddDone) => undefined);
    const creator = createComicsAddCreator({ entries: { list: () => entries }, writer, settings: { get: () => settings }, gateway, refresh, isPhone: () => false, now: () => NOW });
    const ctxOf = (query = ""): AddFormContext => ({ kind: "comic", query, back: vi.fn(), done });
    const handForm = (query = ""): HTMLElement => {
        const host = document.body.createDiv();
        creator.handForm(host, ctxOf(query));
        return host;
    };
    /** Step 2 for a hit; resolves once the form is there. */
    const hitForm = async (picked: AddHit<ComicPayload>): Promise<HTMLElement> => {
        const host = document.body.createDiv();
        creator.hitForm(host, picked, ctxOf());
        await vi.waitFor(() => expect(host.querySelector(".hoard-form")).not.toBeNull());
        return host;
    };
    return { creator, writer, gateway, refresh, done, handForm, hitForm, ctxOf };
}

/** Clicks "Add to hoard" and waits until the save is done. */
const submit = (form: HTMLElement): Promise<void> => formDriver(form).submit();

describe("createComicsAddCreator by hand", () => {
    it("starts the form with the search text as the title", () => {
        const { handForm } = setup();
        expect(formDriver(handForm("Tower")).field<HTMLInputElement>("Title").value).toBe("Tower");
    });

    it("adds by hand as Plan to read and reports the new id", async () => {
        const { writer, done, handForm } = setup();
        const form = handForm();
        const d = formDriver(form);
        d.type("Title", "Tower");
        await d.submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ id: "Comics/Tower", name: "Tower", status: "Plan to read", dateAdded: NOW.toISOString() }));
        expect(done).toHaveBeenCalledWith({ kind: "comic", id: "Comics/Tower" });
        expect(Notice.shown).toContain('"Tower" added to Hoard.');
    });

    it("warns about a taken name, and Continue adds it anyway", async () => {
        const { writer, done, handForm } = setup({ entries: [fakeComic({ name: "Solo" })] });
        const form = handForm("Solo");
        await submit(form);
        expect(form.querySelector(".hoard-duplicate")).not.toBeNull();
        expect(writer.create).not.toHaveBeenCalled();
        form.querySelector<HTMLElement>(".hoard-duplicate .mod-cta")?.click();
        await vi.waitFor(() => expect(done).toHaveBeenCalledWith({ kind: "comic", id: "Comics/Solo" }));
    });

    it("saves a volume comic with its volumes and a future release date as To be released", async () => {
        const { writer, handForm } = setup();
        const form = handForm("Berserk");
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
        const { done, handForm } = setup({ created: null });
        const form = handForm("Tower");
        await submit(form);
        expect(done).not.toHaveBeenCalled();
        expect(form.querySelector(".hoard-form")).not.toBeNull();
        expect(Notice.shown).toEqual([]);
    });
});

const categoryChips = (form: HTMLElement): string[] => {
    const row = Array.from(form.querySelectorAll(".hoard-chips")).find((box) => box.querySelector("input")?.getAttribute("aria-label") === "Category");
    return Array.from(row?.querySelectorAll(".hoard-chips__chip-text") ?? []).map((c) => c.textContent ?? "");
};

describe("createComicsAddCreator with a hit", () => {
    it("prefills the category from the source kind", async () => {
        const { hitForm } = setup({ mapping: { Manhwa: "Webtoon" } });
        expect(categoryChips(await hitForm(addHit({ hit: hit("tenrai", { malId: 1, kind: "Manhwa" }) })))).toEqual(["Webtoon"]);
    });

    it("fetches the details after a hit, prefills the form and adopts the answer after saving", async () => {
        const { hitForm, gateway, writer, refresh, done } = setup({
            details: answer({ author: ["Kentaro Miura"], totalChapters: 380, coverUrl: "https://c/b.jpg", releaseDate: "1989-08-25", url: "https://myanimelist.net/manga/2" }),
        });
        const form = await hitForm(addHit({ hit: hit("tenrai", { malId: 7, title: "Berserk", authors: ["Miura"], kind: "Manga" }) }));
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
        const { hitForm, writer } = setup({ details: answer({ author: ["Kentaro Miura"] }) });
        const form = await hitForm(addHit({ hit: hit("tenrai", { malId: 7, title: "Berserk" }) }));
        const input = formDriver(form).field<HTMLInputElement>("Author");
        input.value = "Miura Kentaro";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        await formDriver(form).submit();
        expect(writer.create).toHaveBeenCalledWith(expect.objectContaining({ author: ["Kentaro Miura", "Miura Kentaro"] }));
    });

    it("starts from the hit alone when the details fail, and adopts nothing", async () => {
        const { hitForm, refresh } = setup({ details: FAILED });
        const form = await hitForm(addHit({ hit: hit("wikidata", { wikidataId: "Q3", title: "Tintin", authors: ["Hergé"], kind: "Comic" }) }));
        expect(categoryChips(form)).toEqual(["Comic"]);
        await formDriver(form).submit();
        expect(refresh.adopt).not.toHaveBeenCalled();
    });

    it("shows the hint for a hit that is in the library, and none otherwise", async () => {
        const { hitForm } = setup();
        const payload: ComicPayload = { hit: hit("tenrai", { malId: 7, title: "Berserk" }) };
        expect((await hitForm(addHit(payload, true))).querySelector(".hoard-add-hint")).not.toBeNull();
        expect((await hitForm(addHit(payload))).querySelector(".hoard-add-hint")).toBeNull();
    });

    it("asks no details for a hit whose payload already carries the answer", async () => {
        const { hitForm, gateway } = setup();
        const data: ComicSourceData = { ...emptyComicSourceData(), totalChapters: 66 };
        const form = await hitForm(addHit({ hit: hit("comicvine", { comicVineId: 4, title: "Saga", kind: "Comic" }), data }));
        expect(formDriver(form).field<HTMLInputElement>("Total chapters").value).toBe("66");
        expect(gateway.details).not.toHaveBeenCalled();
    });
});

describe("createComicsAddCreator totals lock", () => {
    const LABEL = "Keep volumes and chapters as they are";

    async function form(data: Partial<ComicSourceData>) {
        const ctx = setup({ details: answer(data) });
        const el = await ctx.hitForm(addHit({ hit: hit("tenrai", { malId: 7, title: "Berserk" }) }));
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
