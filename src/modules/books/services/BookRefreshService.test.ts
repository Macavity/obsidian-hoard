import { describe, expect, it, vi } from "vitest";
import { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { BookDetails } from "../../../shared/api/bookTypes";
import { FAILED, found, NO_KEY, NOT_FOUND, type LookupResult } from "../../../shared/api/lookup";
import { LocalStore } from "../../../shared/storage/LocalStore";
import { fakeBook } from "../domain/entryFakes";
import type { BookEntry } from "../domain/model";
import { bookGaps } from "../domain/gaps";
import { emptyBookSourceData } from "../domain/sourceData";
import { BookRefreshService } from "./BookRefreshService";
import { BookSourceCache } from "./BookSourceCache";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

const details = (part: Partial<BookDetails> = {}): BookDetails => ({
    openLibraryId: "OL1W",
    title: "Dune",
    authors: [],
    year: "",
    coverUrl: "",
    isbns: [],
    pages: 0,
    url: "",
    ...part,
});

/** Runs a background task at once. */
const atOnce = { enqueue: <T,>(task: () => Promise<T>): Promise<T> => task(), stop: vi.fn() };

function refreshFor(entry: BookEntry, data: Partial<BookDetails> | LookupResult<BookDetails>, opts: { queue?: typeof atOnce | ApiCheckQueue } = {}) {
    let file: unknown;
    const store = new LocalStore({ loadData: () => Promise.resolve(file), saveData: (d) => { file = d; return Promise.resolve(); } });
    const clock = { now: 1_000 * DAY };
    const cache = new BookSourceCache(store, () => clock.now);
    const notes = new Map([[entry.id, entry]]);
    const order: string[] = [];
    const writer = {
        flush: vi.fn(() => {
            order.push("flush");
            return Promise.resolve();
        }),
        saveQuiet: vi.fn((before: BookEntry, after: BookEntry) => {
            order.push("saveQuiet");
            notes.set(after.id, after);
            return Promise.resolve({ id: before.id, ok: true });
        }),
    };
    const result = "status" in data ? data : found(details(data));
    const gateway = {
        details: vi.fn((): Promise<LookupResult<BookDetails>> => Promise.resolve(result)),
        resolveIsbn: vi.fn((): Promise<LookupResult<BookDetails>> => Promise.resolve(result)),
    };
    const service = new BookRefreshService({ get: (id) => notes.get(id) }, writer, cache, gateway, opts.queue ?? atOnce);
    return { service, writer, gateway, cache, order, clock, note: () => notes.get(entry.id) };
}

describe("BookRefreshService.refreshEntry", () => {
    it("writes pending clicks first, adopts the answer quietly and never lowers the page total", async () => {
        const { service, writer, order, cache } = refreshFor(fakeBook({ id: "Books/A", openLibraryId: "OL1W", totalPages: 500 }), { pages: 600, coverUrl: "https://c/x.jpg", url: "https://openlibrary.org/works/OL1W", authors: ["Herbert"] });
        expect(await service.refreshEntry("Books/A")).toBe("done");
        expect(order).toEqual(["flush", "saveQuiet"]);
        expect(writer.saveQuiet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ totalPages: 500, cover: "https://c/x.jpg", url: "https://openlibrary.org/works/OL1W", dateModified: "" }));
        expect(cache.get("openlibrary:OL1W")).toMatchObject({ authors: ["Herbert"], pages: 600 });
        expect(cache.due("openlibrary:OL1W", "details")).toBe(false);
        expect(cache.due("openlibrary:OL1W", "cover")).toBe(false);
    });

    it("fills an unknown page total and keeps the cache's held values", async () => {
        const { service, cache, note } = refreshFor(fakeBook({ id: "Books/B", openLibraryId: "OL1W" }), { pages: 412, year: "" });
        await cache.patch("openlibrary:OL1W", { year: "1965" });
        expect(await service.refreshEntry("Books/B")).toBe("done");
        expect(note()?.totalPages).toBe(412);
        expect(cache.get("openlibrary:OL1W")?.year).toBe("1965");
        expect(cache.due("openlibrary:OL1W", "cover")).toBe(false);
    });

    it("a malformed id in the note is replaced by the resolved work id", async () => {
        const { service, note } = refreshFor(fakeBook({ id: "Books/M", isbn: "9780441172719", openLibraryId: "junk" }), { openLibraryId: "OL7W" });
        await service.refreshEntry("Books/M");
        expect(note()?.openLibraryId).toBe("OL7W");
    });

    it("a book with neither work id nor ISBN is not looked up", async () => {
        const { service, gateway } = refreshFor(fakeBook({ id: "Books/C" }), {});
        expect(await service.refreshEntry("Books/C")).toBe("noid");
        expect(await service.refreshEntry("Books/missing")).toBe("noid");
        expect(gateway.details).not.toHaveBeenCalled();
        expect(gateway.resolveIsbn).not.toHaveBeenCalled();
    });

    it("asks with the work id a link derives and writes it as a property", async () => {
        const { service, gateway, note } = refreshFor(fakeBook({ id: "Books/D", url: "https://openlibrary.org/works/OL9W" }), details({ openLibraryId: "OL9W" }));
        expect(await service.refreshEntry("Books/D")).toBe("done");
        expect(gateway.details).toHaveBeenCalledWith("OL9W");
        expect(note()?.openLibraryId).toBe("OL9W");
    });

    it("resolves a book known only by its ISBN and writes the work id into the note", async () => {
        const { service, gateway, note, cache } = refreshFor(fakeBook({ id: "Books/E", isbn: "9780441013593" }), { openLibraryId: "OL5W", authors: ["Herbert"] });
        expect(await service.refreshEntry("Books/E")).toBe("done");
        expect(gateway.resolveIsbn).toHaveBeenCalledWith("9780441013593");
        expect(gateway.details).not.toHaveBeenCalled();
        expect(note()?.openLibraryId).toBe("OL5W");
        expect(cache.get("openlibrary:OL5W")?.authors).toEqual(["Herbert"]);
    });

    it("writes nothing when nothing changes, and is unsaved when the note cannot be saved", async () => {
        const quiet = refreshFor(fakeBook({ id: "Books/F", openLibraryId: "OL1W", cover: "https://c.jpg" }), { authors: ["X"] });
        expect(await quiet.service.refreshEntry("Books/F")).toBe("done");
        expect(quiet.writer.saveQuiet).not.toHaveBeenCalled();
        const broken = refreshFor(fakeBook({ id: "Books/G", openLibraryId: "OL1W" }), { coverUrl: "https://c.jpg" });
        broken.writer.saveQuiet.mockResolvedValue({ id: "Books/G", ok: false });
        expect(await broken.service.refreshEntry("Books/G")).toBe("unsaved");
    });

    it("records no hit as notfound and an outage as transient: due again after an hour", async () => {
        const none = refreshFor(fakeBook({ id: "Books/H", openLibraryId: "OL1W" }), NOT_FOUND);
        expect(await none.service.refreshEntry("Books/H")).toBe("notfound");
        none.clock.now += HOUR;
        expect(none.cache.due("openlibrary:OL1W", "details")).toBe(false);
        const down = refreshFor(fakeBook({ id: "Books/I", openLibraryId: "OL1W" }), FAILED);
        expect(await down.service.refreshEntry("Books/I")).toBe("failed");
        expect(down.cache.due("openlibrary:OL1W", "details")).toBe(false);
        down.clock.now += HOUR;
        expect(down.cache.due("openlibrary:OL1W", "details")).toBe(true);
    });

    it("keeps the retry state of an ISBN-only book under its ISBN", async () => {
        const { service, cache } = refreshFor(fakeBook({ id: "Books/J", isbn: "9780441013593" }), FAILED);
        expect(await service.refreshEntry("Books/J")).toBe("failed");
        expect(cache.due("isbn:9780441013593", "details")).toBe(false);
    });
});

describe("BookRefreshService.refreshCover", () => {
    it("replaces a set cover, which refreshEntry does not", async () => {
        const book = fakeBook({ id: "Books/K", openLibraryId: "OL1W", cover: "https://old.jpg" });
        const entry = refreshFor(book, { coverUrl: "https://new.jpg" });
        await entry.service.refreshEntry("Books/K");
        expect(entry.note()?.cover).toBe("https://old.jpg");
        const card = refreshFor(book, { coverUrl: "https://new.jpg" });
        expect(await card.service.refreshCover("Books/K")).toBe("found");
        expect(card.note()?.cover).toBe("https://new.jpg");
        expect(card.order).toEqual(["flush", "saveQuiet"]);
        expect(card.cache.due("openlibrary:OL1W", "cover")).toBe(false);
    });

    it("says what went wrong: no id, no cover, a failed lookup, an unsaved note", async () => {
        expect(await refreshFor(fakeBook({ id: "Books/L" }), {}).service.refreshCover("Books/L")).toBe("noid");
        const none = refreshFor(fakeBook({ id: "Books/M", openLibraryId: "OL1W" }), {});
        expect(await none.service.refreshCover("Books/M")).toBe("notfound");
        expect(none.cache.due("openlibrary:OL1W", "cover")).toBe(false);
        expect(await refreshFor(fakeBook({ id: "Books/N", openLibraryId: "OL1W" }), NOT_FOUND).service.refreshCover("Books/N")).toBe("notfound");
        expect(await refreshFor(fakeBook({ id: "Books/O", openLibraryId: "OL1W" }), FAILED).service.refreshCover("Books/O")).toBe("failed");
        expect(await refreshFor(fakeBook({ id: "Books/P", openLibraryId: "OL1W" }), NO_KEY).service.refreshCover("Books/P")).toBe("failed");
        const unsaved = refreshFor(fakeBook({ id: "Books/Q", openLibraryId: "OL1W" }), { coverUrl: "https://c.jpg" });
        unsaved.writer.saveQuiet.mockResolvedValue({ id: "Books/Q", ok: false });
        expect(await unsaved.service.refreshCover("Books/Q")).toBe("failed");
    });
});

describe("BookRefreshService background", () => {
    it("a fetch for the cover alone writes the id and cover and leaves the page total", async () => {
        const { service, note } = refreshFor(fakeBook({ id: "Books/R", isbn: "9780441013593", totalPages: 10 }), { openLibraryId: "OL4W", coverUrl: "https://c/r.jpg", pages: 99, url: "https://u" });
        service.queueCover("Books/R");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c/r.jpg"));
        expect(note()).toMatchObject({ openLibraryId: "OL4W", totalPages: 10, url: "" });
    });

    it("queues a cover only for a card with an id and no cover, and not again before it is due", async () => {
        const { service, gateway, cache, clock } = refreshFor(fakeBook({ id: "Books/S", openLibraryId: "OL1W" }), NOT_FOUND);
        service.queueCover("Books/S");
        await vi.waitFor(() => expect(cache.due("openlibrary:OL1W", "cover")).toBe(false));
        await new Promise((resolve) => setTimeout(resolve, 0));
        service.queueCover("Books/S");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        clock.now += 7 * DAY;
        service.queueCover("Books/S");
        expect(gateway.details).toHaveBeenCalledTimes(2);
        const covered = refreshFor(fakeBook({ id: "Books/T", openLibraryId: "OL1W", cover: "https://c.jpg" }), {});
        covered.service.queueCover("Books/T");
        refreshFor(fakeBook({ id: "Books/U" }), {}).service.queueCover("Books/U");
        expect(covered.gateway.details).not.toHaveBeenCalled();
    });

    it("fetches what is due when the detail opens: the details, and the cover when the note has none", async () => {
        const { service, gateway, cache, note } = refreshFor(fakeBook({ id: "Books/V", openLibraryId: "OL1W" }), { coverUrl: "https://c.jpg", authors: ["A"] });
        service.refreshDue("Books/V");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c.jpg"));
        await vi.waitFor(() => expect(cache.due("openlibrary:OL1W", "details")).toBe(false));
        service.refreshDue("Books/V");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        const covered = refreshFor(fakeBook({ id: "Books/W", openLibraryId: "OL1W", cover: "https://c.jpg" }), { authors: ["B"] });
        covered.service.refreshDue("Books/W");
        await vi.waitFor(() => expect(covered.cache.get("openlibrary:OL1W")?.authors).toEqual(["B"]));
        const bare = refreshFor(fakeBook({ id: "Books/X" }), {});
        bare.service.refreshDue("Books/X");
        expect(bare.gateway.details).not.toHaveBeenCalled();
    });

    it("with a lock, neither open nor refreshEntry change the page total, and it is not asked", async () => {
        const locked = refreshFor(fakeBook({ id: "Books/L", openLibraryId: "OL1W", totalsLocked: true }), { pages: 412, coverUrl: "https://c.jpg" });
        locked.service.refreshDue("Books/L");
        await vi.waitFor(() => expect(locked.cache.due("openlibrary:OL1W", "details")).toBe(false));
        expect(await locked.service.refreshEntry("Books/L")).toBe("done");
        expect(locked.note()).toMatchObject({ cover: "https://c.jpg", totalPages: 0 });
        expect(locked.cache.lastResult("openlibrary:OL1W", "totals")).toBeUndefined();
    });

    it("resolves an ISBN-only book in the background when the detail opens", async () => {
        const { service, gateway, note } = refreshFor(fakeBook({ id: "Books/Y", isbn: "9780441013593" }), { openLibraryId: "OL6W" });
        service.refreshDue("Books/Y");
        await vi.waitFor(() => expect(note()?.openLibraryId).toBe("OL6W"));
        expect(gateway.resolveIsbn).toHaveBeenCalledOnce();
    });

    it("drops queued work on stop; a running fetch finishes", async () => {
        const queue = new ApiCheckQueue(1, 0);
        const first = refreshFor(fakeBook({ id: "Books/Z", openLibraryId: "OL1W" }), {}, { queue });
        let release = (): void => undefined;
        first.gateway.details.mockImplementation(() => new Promise((resolve) => { release = () => resolve(found(details({ authors: ["A"] }))); }));
        first.service.queueCover("Books/Z");
        first.service.refreshDue("Books/Z");
        await vi.waitFor(() => expect(first.gateway.details).toHaveBeenCalledTimes(1));
        first.service.stop();
        release();
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(first.gateway.details).toHaveBeenCalledTimes(1);
        expect(first.cache.due("openlibrary:OL1W", "cover")).toBe(false);
        expect(first.cache.get("openlibrary:OL1W")?.authors).toEqual([]);
    });
});

describe("BookRefreshService page total", () => {
    const totalsGap = (cache: BookSourceCache, entry: BookEntry) => bookGaps(entry, { lastResult: (k, f) => cache.lastResult(k, f) }).find((g) => g.gap === "totals");

    it("an answer without pages is a done refresh that records the page total as notfound", async () => {
        const entry = fakeBook({ id: "Books/P1", openLibraryId: "OL1W", cover: "https://c.jpg" });
        const { service, cache, note } = refreshFor(entry, { authors: ["A"] });
        expect(await service.refreshEntry("Books/P1")).toBe("done");
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBe("notfound");
        expect(totalsGap(cache, note() ?? entry)?.category).toBe("elsewhere");
    });

    it("an answer with pages fills the page total and records it as ok, with the cover check", async () => {
        const { service, cache, note } = refreshFor(fakeBook({ id: "Books/P2", openLibraryId: "OL1W" }), { pages: 412, coverUrl: "https://c/2.jpg" });
        await service.refreshEntry("Books/P2");
        expect(note()?.totalPages).toBe(412);
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBe("ok");
        expect(cache.lastResult("openlibrary:OL1W", "cover")).toBe("ok");
        expect(totalsGap(cache, note() ?? fakeBook())).toBeUndefined();
    });

    it("an outage records the page total as transient: a fillable retry", async () => {
        const entry = fakeBook({ id: "Books/P3", openLibraryId: "OL1W" });
        const { service, cache } = refreshFor(entry, FAILED);
        await service.refreshEntry("Books/P3");
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBe("transient");
        expect(totalsGap(cache, entry)?.reason).toEqual({ kind: "retry" });
    });

    it("a cover-only fetch leaves the page total check alone", async () => {
        const { service, cache, note } = refreshFor(fakeBook({ id: "Books/P4", openLibraryId: "OL1W" }), { coverUrl: "https://c/4.jpg", pages: 99 });
        service.queueCover("Books/P4");
        await vi.waitFor(() => expect(note()?.cover).toBe("https://c/4.jpg"));
        expect(note()?.totalPages).toBe(0);
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBeUndefined();
    });

    it("the detail view asks for an unknown page total alone once the details are held, and adopts it", async () => {
        const entry = fakeBook({ id: "Books/P5", openLibraryId: "OL1W", cover: "https://c.jpg" });
        const { service, gateway, cache, note } = refreshFor(entry, { pages: 300 });
        await cache.recordCheck("openlibrary:OL1W", "details", "ok");
        service.refreshDue("Books/P5");
        await vi.waitFor(() => expect(note()?.totalPages).toBe(300));
        expect(cache.lastResult("openlibrary:OL1W", "totals")).toBe("ok");
        service.refreshDue("Books/P5");
        expect(gateway.details).toHaveBeenCalledTimes(1);
        const known = refreshFor(fakeBook({ id: "Books/P6", openLibraryId: "OL1W", cover: "https://c.jpg", totalPages: 10 }), {});
        await known.cache.recordCheck("openlibrary:OL1W", "details", "ok");
        known.service.refreshDue("Books/P6");
        expect(known.gateway.details).not.toHaveBeenCalled();
    });
});

describe("BookRefreshService.adopt", () => {
    it("fills the cache without a lookup and leaves the note as the form saved it", async () => {
        const { service, gateway, cache, note, order } = refreshFor(fakeBook({ id: "Books/AA", openLibraryId: "OL1W", cover: "https://mine.jpg", totalPages: 120 }), {});
        await service.adopt("Books/AA", { ...emptyBookSourceData(), authors: ["Herbert"], coverUrl: "https://c.jpg", pages: 600, isbns: ["1"] });
        expect(gateway.details).not.toHaveBeenCalled();
        expect(order).toEqual([]);
        expect(note()).toMatchObject({ cover: "https://mine.jpg", totalPages: 120 });
        expect(cache.get("openlibrary:OL1W")).toMatchObject({ authors: ["Herbert"], pages: 600, isbns: ["1"] });
        expect(cache.due("openlibrary:OL1W", "details")).toBe(false);
        expect(cache.due("openlibrary:OL1W", "cover")).toBe(false);
    });

    it("does nothing for a book it cannot find or that has no work id", async () => {
        const { service, cache } = refreshFor(fakeBook({ id: "Books/AB", isbn: "9780441013593" }), {});
        await service.adopt("Books/AB", emptyBookSourceData());
        await service.adopt("Books/missing", emptyBookSourceData());
        expect(cache.get("isbn:9780441013593")).toBeUndefined();
        const bare = refreshFor(fakeBook({ id: "Books/AC", openLibraryId: "OL1W" }), {});
        await bare.service.adopt("Books/AC", emptyBookSourceData());
        expect(bare.cache.due("openlibrary:OL1W", "cover")).toBe(true);
    });
});
