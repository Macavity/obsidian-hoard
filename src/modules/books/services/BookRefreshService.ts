import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { BookDetails } from "../../../shared/api/bookTypes";
import type { LookupResult } from "../../../shared/api/lookup";
import { BackgroundRuns, recordLookupFailure } from "../../../shared/services/backgroundRuns";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { DeviceSourceCache } from "../../../shared/services/SourceCache";
import type { BookEntry } from "../domain/model";
import type { BookSourceData, BookSourceField } from "../domain/sourceData";
import { bookSourceKey, workIdOf } from "../domain/sourceKey";
import { adoptSource } from "../domain/sourceMerge";
import type { BookGateway } from "./BookGateway";
import type { BooksRead } from "./booksReader";
import type { BooksWrite } from "./booksWriter";

export type BookRefreshOutcome = "found" | "notfound" | "failed" | "noid";

/** The books' source cache as the refresh uses it. */
export type BookCache = Pick<DeviceSourceCache<BookSourceData, BookSourceField>, "get" | "patch" | "recordCheck" | "due" | "batch">;

interface Target {
    entry: BookEntry;
    /** '' = asked by the note's ISBN. */
    workId: string;
    /** The cache key: `openlibrary:<work id>`, or `isbn:<isbn>` for the retry state of a book known only by its ISBN. */
    key: string;
}

type Empty = string | number | readonly unknown[];
const filled = (value: Empty): boolean => (Array.isArray(value) ? value.length > 0 : Boolean(value));

const DATA_FIELDS: readonly (keyof BookSourceData)[] = ["authors", "year", "coverUrl", "pages", "isbns", "url"];

/** The fields of an answer that hold a value: a refresh never empties what the cache holds. */
function valuesOf(data: BookSourceData): Partial<BookSourceData> {
    const part: Partial<BookSourceData> = {};
    for (const key of DATA_FIELDS) if (filled(data[key])) Object.assign(part, { [key]: data[key] });
    return part;
}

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
export class BookRefreshService {
    private readonly runs: BackgroundRuns;

    constructor(
        private readonly entries: Pick<BooksRead, "get">,
        private readonly writer: Pick<BooksWrite, "saveQuiet" | "flush">,
        private readonly cache: BookCache,
        private readonly gateway: Pick<BookGateway, "details" | "resolveIsbn">,
        private readonly queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
    ) {
        this.runs = new BackgroundRuns(queue);
    }

    /**
     * A book was just added from `data`: the cache takes the answer. The note stays as the form saved it, which
     * started from this answer; what the user lowered, emptied or left out there is their choice.
     */
    async adopt(id: string, data: BookSourceData): Promise<void> {
        const entry = this.entries.get(id);
        const key = entry ? bookSourceKey(entry) : null;
        if (!entry || !key) return;
        await this.cache.batch(async () => {
            await this.cache.patch(key, valuesOf(data));
            await this.cache.recordCheck(key, "details", "ok");
            if (entry.cover) await this.cache.recordCheck(key, "cover", "ok");
        });
    }

    /** A card without a cover became visible. */
    queueCover(id: string): void {
        const target = this.target(id);
        if (target && !target.entry.cover && this.cache.due(target.key, "cover")) this.runs.run(`cover:${id}`, () => this.fetch(id, ["cover"]));
    }

    /** The detail view opened: fetches what is due in the background. */
    refreshDue(id: string): void {
        const target = this.target(id);
        if (!target) return;
        const wanted: BookSourceField[] = target.entry.cover ? ["details"] : ["details", "cover"];
        const fields = wanted.filter((f) => this.cache.due(target.key, f));
        if (fields.length > 0) this.runs.run(`due:${id}`, () => this.fetch(id, fields));
    }

    /** "Refresh cover" of a card: the one call that replaces a cover the note already has. */
    async refreshCover(id: string): Promise<BookRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, ["cover"]);
        if (result.status === "nokey") return "failed";
        if (result.status !== "found") return result.status;
        if (!result.value.coverUrl) {
            await this.cache.recordCheck(target.key, "cover", "notfound");
            return "notfound";
        }
        const note = await this.writeNote(id, result.value, true, true);
        if (!note) return "failed";
        await this.cache.recordCheck(this.keyAfter(note, result.value), "cover", "ok");
        return "found";
    }

    /** "Refresh all titles" and the detail's refresh: everything for one book; fills an empty cover only, never lowers. */
    async refreshEntry(id: string): Promise<EntryRefreshOutcome> {
        return this.fetch(id, ["details", "cover"]);
    }

    /** The plugin unloads: background fetches that have not started are dropped. */
    stop(): void {
        this.queue.stop();
    }

    private target(id: string): Target | null {
        const entry = this.entries.get(id);
        if (!entry) return null;
        const workId = workIdOf(entry);
        if (workId) return { entry, workId, key: `openlibrary:${workId}` };
        return entry.isbn ? { entry, workId: "", key: `isbn:${entry.isbn}` } : null;
    }

    /** The key the answer is kept under: the note's work id, else the one the answer named. */
    private keyAfter(note: BookEntry, d: BookDetails): string {
        return bookSourceKey(note) ?? `openlibrary:${d.openLibraryId}`;
    }

    /** Asks Open Library by work id, else by ISBN; an answer without a hit is recorded as the check of `fields`. */
    private async lookup(target: Target, fields: readonly BookSourceField[]): Promise<LookupResult<BookDetails>> {
        const result = await (target.workId ? this.gateway.details(target.workId) : this.gateway.resolveIsbn(target.entry.isbn));
        if (result.status !== "found") await recordLookupFailure(this.cache, target.key, fields, result);
        return result;
    }

    /** Asks once and keeps the answer for `fields`. `done` when the answer came and the note holds it, else why not. */
    private async fetch(id: string, fields: readonly BookSourceField[]): Promise<EntryRefreshOutcome> {
        const target = this.target(id);
        if (!target) return "noid";
        const result = await this.lookup(target, fields);
        if (result.status !== "found") return result.status;
        const note = await this.writeNote(id, result.value, false, !fields.includes("details"));
        if (!note) return "unsaved";
        const key = this.keyAfter(note, result.value);
        await this.cache.batch(async () => {
            if (fields.includes("details")) {
                await this.cache.patch(key, valuesOf(sourceDataOf(result.value)));
                await this.cache.recordCheck(key, "details", "ok");
            }
            if (fields.includes("cover")) await this.cache.recordCheck(key, "cover", note.cover ? "ok" : "notfound");
        });
        return "done";
    }

    /**
     * Writes from the note's current state; the entry as the note now holds it, or null. Queued clicks are written
     * first: a save drops the queued edit of its entry, so it must already be in the state this write starts from.
     */
    private async writeNote(id: string, d: BookDetails, replaceCover: boolean, coverOnly: boolean): Promise<BookEntry | null> {
        await this.writer.flush();
        const before = this.entries.get(id);
        if (!before) return null;
        const after = noteAfter(before, d, replaceCover, coverOnly);
        if (JSON.stringify(after) === JSON.stringify(before)) return before;
        return (await this.writer.saveQuiet(before, after)).ok ? after : null;
    }
}
