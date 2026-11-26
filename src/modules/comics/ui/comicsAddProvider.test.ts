import { afterEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import { formDriver } from "../../../../test/helpers/formDriver";
import type { AddDone, AddFormContext } from "../../add/exports";
import { fakeComic } from "../domain/entryFakes";
import type { ComicEntry } from "../domain/model";
import { createComicsAddProvider } from "./comicsAddProvider";

const NOW = new Date(2026, 10, 26, 10, 0);
const SETTINGS = { ratingTiers: [], halfStarRatings: false, dateFormat: "iso" as const };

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
    const provider = createComicsAddProvider({ entries: { list: () => entries }, writer, settings: { get: () => SETTINGS }, isPhone: () => false, now: () => NOW });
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
    it("offers the kind comic, by hand only: a search finds nothing and no link is resolved", async () => {
        const { provider } = setup();
        expect(provider.kinds).toEqual(["comic"]);
        expect(await provider.search("comic", "tower")).toEqual({ hits: [] });
        expect("resolveUrl" in provider).toBe(false);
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
