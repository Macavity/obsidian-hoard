import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { BookDetails } from "../../../shared/api/bookTypes";
import type { LookupResult } from "../../../shared/api/lookup";
import { recordLookupFailure } from "../../../shared/services/backgroundRuns";
import { EntrySourceRefresh, type RefreshCache, type RefreshField } from "../../../shared/services/EntrySourceRefresh";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { BookEntry } from "../domain/model";
import type { BookSourceData } from "../domain/sourceData";
import { bookSourceKey, workIdOf } from "../domain/sourceKey";
import { adoptSource } from "../domain/sourceMerge";
import type { BookGateway } from "./BookGateway";
import type { BooksRead } from "./booksReader";
import type { BooksWrite } from "./booksWriter";

export type BookRefreshOutcome = "found" | "notfound" | "failed" | "noid";

/** The books' source cache as the refresh uses it. */
export type BookCache = RefreshCache<BookSourceData>;

interface Target {
    entry: BookEntry;
    /** '' = asked by the note's ISBN. */
    workId: string;
    /** The cache key: `openlibrary:<work id>`, or `isbn:<isbn>` for the retry state of a book known only by its ISBN. */
    key: string;
}

const DATA_FIELDS: readonly (keyof BookSourceData)[] = ["authors", "year", "coverUrl", "pages", "isbns", "url"];

const sourceDataOf = (d: BookDetails): BookSourceData => ({ authors: d.authors, year: d.year, coverUrl: d.coverUrl, pages: d.pages, isbns: d.isbns, url: d.url });

/**
 * The note after an answer: `adoptSource` (work id, link and cover when empty, page total only while unknown); with
 * `replaceCover` the answer's cover replaces a set one, with `coverOnly` (a fetch for the cover alone) only the id and
 * an empty cover are filled.
 */
function noteAfter(e: BookEntry, d: BookDetails, replaceCover: boolean, coverOnly: boolean): BookEntry {
    const after = coverOnly ? { ...e, openLibraryId: e.openLibraryId || d.openLibraryId, cover: e.cover || d.coverUrl } : adoptSource(e, sourceDataOf(d), d.openLibraryId);
    return replaceCover && d.coverUrl ? { ...after, cover: d.coverUrl } : after;
}

/**
 * Fetches Open Library data for books that carry a work id or an ISBN and keeps it: work id, link, cover and page total
 * in the note (quietly, only ever additive, a set cover replaced only by `refreshCover`), the rest in the device cache
 * under `openlibrary:<work id>`. A book known only by its ISBN is resolved through it and gets the work id written. A
 * book with neither gets no request ("No guessing"). A failed or empty answer changes nothing but the retry state.
 */
export class BookRefreshService extends EntrySourceRefresh<BookEntry, BookSourceData, Target> {
    constructor(
        entries: Pick<BooksRead, "get">,
        writer: Pick<BooksWrite, "saveQuiet" | "flush">,
        cache: BookCache,
        private readonly gateway: Pick<BookGateway, "details" | "resolveIsbn">,
        queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
    ) {
        super(entries, writer, cache, queue, DATA_FIELDS);
    }

    /** "Refresh cover" of a card: the one call that replaces a cover the note already has. */
    async refreshCover(id: string): Promise<BookRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, ["cover"]);
        if (result.status === "nokey") return "failed";
        if (result.status !== "found") return result.status;
        const d = result.value;
        if (!d.coverUrl) {
            await this.cache.recordCheck(target.key, "cover", "notfound");
            return "notfound";
        }
        const note = await this.writeNote(id, (e) => noteAfter(e, d, true, true));
        if (!note) return "failed";
        await this.cache.recordCheck(this.keyAfter(note, d), "cover", "ok");
        return "found";
    }

    protected target(id: string): Target | null {
        const entry = this.entries.get(id);
        if (!entry) return null;
        const workId = workIdOf(entry);
        if (workId) return { entry, workId, key: `openlibrary:${workId}` };
        return entry.isbn ? { entry, workId: "", key: `isbn:${entry.isbn}` } : null;
    }

    protected adoptKey(entry: BookEntry): string | null {
        return bookSourceKey(entry);
    }

    /** The key the answer is kept under: the note's work id, else the one the answer named. */
    private keyAfter(note: BookEntry, d: BookDetails): string {
        return bookSourceKey(note) ?? `openlibrary:${d.openLibraryId}`;
    }

    /** Asks Open Library by work id, else by ISBN; an answer without a hit is recorded as the check of `fields`. */
    private async lookup(target: Target, fields: readonly RefreshField[]): Promise<LookupResult<BookDetails>> {
        const result = await (target.workId ? this.gateway.details(target.workId) : this.gateway.resolveIsbn(target.entry.isbn));
        if (result.status !== "found") await recordLookupFailure(this.cache, target.key, fields, result);
        return result;
    }

    protected async fetch(id: string, fields: readonly RefreshField[]): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        const d = result.value;
        const note = await this.writeNote(id, (e) => noteAfter(e, d, false, !fields.includes("details")));
        if (!note) return "unsaved";
        await this.keepAnswer(this.keyAfter(note, d), fields, sourceDataOf(d), note.cover !== "");
        return "done";
    }
}
