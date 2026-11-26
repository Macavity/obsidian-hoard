import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notice } from "../../../../test/__mocks__/obsidian";
import type { LookupResult } from "../../../shared/api/lookup";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { setLanguage } from "../../../shared/i18n";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry } from "../domain/model";
import { mountCollectionButton, renderCollectionButton } from "./collectionButton";
import type { DetailCollections } from "./detailContext";

const COLLECTION: TmdbCollection = {
    id: 2344,
    name: "The Matrix Collection",
    overview: "",
    posterUrl: "",
    parts: [
        { tmdbId: 603, title: "The Matrix", releaseDate: "1999-03-31", posterUrl: "" },
        { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "" },
        { tmdbId: 605, title: "The Matrix Revolutions", releaseDate: "2003-11-05", posterUrl: "" },
    ],
};

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function collections(result: LookupResult<TmdbCollection> | "throws", key = true) {
    return {
        hasKey: vi.fn(() => key),
        find: vi.fn(() => (result === "throws" ? Promise.reject(new Error("boom")) : Promise.resolve(result))),
        open: vi.fn(),
    } satisfies DetailCollections;
}

beforeEach(() => setLanguage("en"));
afterEach(() => vi.restoreAllMocks());

describe("renderCollectionButton", () => {
    it("is disabled with a hint about the TMDB key when no key is set", () => {
        const host = document.createElement("div");
        renderCollectionButton(host, { kind: "nokey" }, vi.fn());
        const button = host.querySelector("button");
        expect(button?.getAttribute("aria-disabled")).toBe("true");
        expect(button?.getAttribute("aria-label")).toMatch(/TMDB/);
        expect(button?.getAttribute("data-tooltip")).toMatch(/settings/);
    });

    it("says why on a click or tap without a key and never opens the dialog", () => {
        Notice.shown.length = 0;
        const host = document.createElement("div");
        const onOpen = vi.fn();
        renderCollectionButton(host, { kind: "nokey" }, onOpen);
        const button = host.querySelector("button");
        expect(button?.disabled).toBe(false);
        button?.click();
        expect(onOpen).not.toHaveBeenCalled();
        expect(Notice.shown).toEqual([button?.getAttribute("aria-label")]);
    });

    it("shows nothing while loading or without a collection", () => {
        const host = document.createElement("div");
        renderCollectionButton(host, { kind: "loading" }, vi.fn());
        expect(host.childElementCount).toBe(0);
        renderCollectionButton(host, { kind: "none" }, vi.fn());
        expect(host.childElementCount).toBe(0);
    });

    it("names the missing parts in accent and opens the dialog", () => {
        const host = document.createElement("div");
        const onOpen = vi.fn();
        renderCollectionButton(host, { kind: "found", name: "Matrix", missing: 2 }, onOpen);
        const button = host.querySelector("button");
        expect(button?.querySelector(".hoard-collection-button__label")?.textContent).toBe("Collection · 2 missing");
        expect(button?.querySelector(".hoard-collection-button__count")?.getAttribute("data-missing")).toBe("2");
        expect(button?.classList.contains("has-missing")).toBe(true);
        expect(button?.getAttribute("aria-label")).toBe("Matrix: 2 not in your library");
        expect(button?.querySelector("[data-icon='layers']")).not.toBeNull();
        button?.click();
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it("is plain when every part is in the library", () => {
        const host = document.createElement("div");
        renderCollectionButton(host, { kind: "found", name: "Matrix", missing: 0 }, vi.fn());
        const button = host.querySelector("button");
        expect(button?.querySelector(".hoard-collection-button__label")?.textContent).toBe("Collection");
        expect(button?.querySelector(".hoard-collection-button__count")).toBeNull();
        expect(button?.classList.contains("has-missing")).toBe(false);
        expect(button?.getAttribute("aria-label")).toBe("Matrix: all in your library");
    });
});

describe("mountCollectionButton", () => {
    it("shows the disabled button on every film without a key and asks nothing", () => {
        const host = document.createElement("div");
        const c = collections({ status: "nokey" }, false);
        mountCollectionButton(host, movie({ name: "No ids" }), () => [], c, vi.fn());
        expect(host.querySelector("button")?.getAttribute("aria-disabled")).toBe("true");
        expect(c.find).not.toHaveBeenCalled();
    });

    it("never shows a button on a series or an anime", async () => {
        for (const entry of [series([], { tmdbId: 1399 }), series([], { type: "Anime", malId: 1 })]) {
            for (const key of [true, false]) {
                const host = document.createElement("div");
                const c = collections({ status: "found", value: COLLECTION }, key);
                mountCollectionButton(host, entry, () => [], c, vi.fn());
                await settle();
                expect(host.querySelector("button")).toBeNull();
                expect(c.find).not.toHaveBeenCalled();
            }
        }
    });

    it("shows no button for a film without a source id", async () => {
        const host = document.createElement("div");
        const c = collections({ status: "found", value: COLLECTION });
        mountCollectionButton(host, movie({ url: "" }), () => [], c, vi.fn());
        await settle();
        expect(host.querySelector("button")).toBeNull();
        expect(c.find).not.toHaveBeenCalled();
    });

    it("asks by the film's ids, counts the missing parts and opens the collection", async () => {
        const host = document.createElement("div");
        const c = collections({ status: "found", value: COLLECTION });
        const owned: WatchEntry[] = [movie({ id: "Movie/M", tmdbId: 603 })];
        const closeDetail = vi.fn();
        mountCollectionButton(host, owned[0] as WatchEntry, () => owned, c, closeDetail);
        expect(host.querySelector("button")).toBeNull();
        await settle();
        expect(c.find).toHaveBeenCalledWith({ imdbId: "", tmdbId: 603, malId: 0 });
        const button = host.querySelector("button");
        expect(button?.textContent).toBe("Collection · 2 missing");
        button?.click();
        expect(c.open).toHaveBeenCalledWith(COLLECTION, closeDetail);
    });

    it("recounts when the library changes", async () => {
        const host = document.createElement("div");
        const owned: WatchEntry[] = [movie({ id: "Movie/M", tmdbId: 603 })];
        const handle = mountCollectionButton(host, owned[0] as WatchEntry, () => owned, collections({ status: "found", value: COLLECTION }), vi.fn());
        await settle();
        owned.push(movie({ id: "Movie/R", tmdbId: 604 }));
        handle.recount();
        expect(host.querySelector("button")?.textContent).toBe("Collection · 1 missing");
    });

    it("shows nothing when there is no collection or the request fails", async () => {
        const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
        for (const result of [{ status: "notfound" } as const, { status: "failed" } as const, "throws" as const]) {
            const host = document.createElement("div");
            mountCollectionButton(host, movie({ tmdbId: 1 }), () => [], collections(result), vi.fn());
            await settle();
            expect(host.querySelector("button")).toBeNull();
        }
        expect(errors).toHaveBeenCalledOnce();
    });

    it("paints nothing once destroyed", async () => {
        const host = document.createElement("div");
        const handle = mountCollectionButton(host, movie({ tmdbId: 603 }), () => [], collections({ status: "found", value: COLLECTION }), vi.fn());
        handle.destroy();
        await settle();
        expect(host.querySelector("button")).toBeNull();
    });
});
