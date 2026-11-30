import type { ApiCheckQueue } from "../../../shared/api/apiCheckQueue";
import type { BookDetails } from "../../../shared/api/bookTypes";
import type { LookupResult } from "../../../shared/api/lookup";
import { EntrySourceRefresh, type RefreshCache, type RefreshTarget } from "../../../shared/services/EntrySourceRefresh";
import type { EntryRefreshOutcome } from "../../../shared/services/refreshAll";
import type { BookEntry } from "../domain/model";
import type { BookSourceData, BookSourceField } from "../domain/sourceData";
import { bookCheckKey, bookSourceKey, WORK_ID, workIdOf } from "../domain/sourceKey";
import { adoptSource } from "../domain/sourceMerge";
import type { BookGateway } from "./BookGateway";
import type { BooksRead } from "./booksReader";
import type { BooksWrite } from "./booksWriter";

export type BookRefreshOutcome = "found" | "notfound" | "failed" | "noid";

/** The books' source cache as the refresh uses it. */
export type BookCache = RefreshCache<BookSourceData, "totals">;

const DATA_FIELDS: readonly (keyof BookSourceData)[] = ["authors", "year", "coverUrl", "pages", "isbns", "url"];

const sourceDataOf = (d: BookDetails): BookSourceData => ({ authors: d.authors, year: d.year, coverUrl: d.coverUrl, pages: d.pages, isbns: d.isbns, url: d.url });

/**
 * The note after an answer: `adoptSource` (work id, link and cover when empty, page total only while unknown); with
 * `replaceCover` the answer's cover replaces a set one, with `coverOnly` (a fetch for the cover alone) only the id and
 * an empty cover are filled.
 */
function noteAfter(e: BookEntry, d: BookDetails, replaceCover: boolean, coverOnly: boolean): BookEntry {
    const after = coverOnly ? { ...e, openLibraryId: WORK_ID.test(e.openLibraryId) ? e.openLibraryId : d.openLibraryId, cover: e.cover || d.coverUrl } : adoptSource(e, sourceDataOf(d), d.openLibraryId);
    return replaceCover && d.coverUrl ? { ...after, cover: d.coverUrl } : after;
}

/**
 * Fetches Open Library data for books that carry a work id or an ISBN and keeps it: work id, link, cover and page total
 * in the note (quietly, only ever additive, a set cover replaced only by `refreshCover`), the rest in the device cache
 * under `openlibrary:<work id>`. A book known only by its ISBN is resolved through it and gets the work id written. A
 * book with neither gets no request ("No guessing"). A failed or empty answer changes nothing but the retry state.
 */
export class BookRefreshService extends EntrySourceRefresh<BookEntry, BookSourceData, BookDetails, "totals"> {
    constructor(
        entries: Pick<BooksRead, "get">,
        writer: Pick<BooksWrite, "saveQuiet" | "flush">,
        cache: BookCache,
        private readonly gateway: Pick<BookGateway, "details" | "resolveIsbn">,
        queue: Pick<ApiCheckQueue, "enqueue" | "stop">,
    ) {
        super(entries, writer, cache, queue, DATA_FIELDS, ["totals"]);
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

    /** `openlibrary:<work id>`, or `isbn:<isbn>` for the retry state of a book known only by its ISBN. */
    protected keyOf(entry: BookEntry): string | null {
        return bookCheckKey(entry);
    }

    protected adoptKey(entry: BookEntry): string | null {
        return bookSourceKey(entry);
    }

    /** A book without a page total asks for it when its detail view opens; a locked one never. */
    protected override missingExtras(entry: BookEntry): readonly "totals"[] {
        return !entry.totalsLocked && entry.totalPages === 0 ? ["totals"] : [];
    }

    /** A locked book keeps its page total: no refresh asks for it. */
    protected override extrasOf(entry: BookEntry): readonly "totals"[] {
        return entry.totalsLocked ? [] : ["totals"];
    }

    /** Asks Open Library by work id, else by ISBN. */
    protected ask(entry: BookEntry): Promise<LookupResult<BookDetails>> {
        const workId = workIdOf(entry);
        return workId ? this.gateway.details(workId) : this.gateway.resolveIsbn(entry.isbn);
    }

    protected async settle(id: string, _target: RefreshTarget<BookEntry>, d: BookDetails, fields: readonly BookSourceField[]): Promise<EntryRefreshOutcome> {
        const coverOnly = !fields.includes("details") && !fields.includes("totals");
        const note = await this.writeNote(id, (e) => noteAfter(e, d, false, coverOnly));
        if (!note) return "unsaved";
        await this.keepAnswer(this.keyAfter(note, d), fields, sourceDataOf(d), note.cover !== "", false, () => note.totalPages > 0);
        return "done";
    }

    /** The key the answer is kept under: the note's work id, else the one the answer named. */
    private keyAfter(note: BookEntry, d: BookDetails): string {
        return bookSourceKey(note) ?? `openlibrary:${d.openLibraryId}`;
    }
}
