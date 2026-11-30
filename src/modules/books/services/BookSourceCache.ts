import { readWholeCount, readRecord, readString, readStringList } from "../../../shared/domain/read";
import { DeviceSourceCache, type SourceCacheSpec } from "../../../shared/services/SourceCache";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { emptyBookSourceData, type BookSourceData, type BookSourceField } from "../domain/sourceData";

function readData(v: unknown): BookSourceData {
    const r = readRecord(v);
    return {
        authors: readStringList(r.authors),
        year: readString(r.year),
        coverUrl: readString(r.coverUrl),
        pages: readWholeCount(r.pages),
        isbns: readStringList(r.isbns),
        url: readString(r.url),
    };
}

/** The books' slice of the device store. The cover and the page total live in the note, so only their checks count. */
const BOOK_SOURCES: SourceCacheSpec<BookSourceData, BookSourceField> = {
    storeKey: "bookSources",
    fields: ["details", "cover", "totals"],
    empty: emptyBookSourceData,
    read: readData,
    has: {},
};

/** The books' source cache, keyed by `openlibrary:<work id>`; a found answer is final. */
export class BookSourceCache extends DeviceSourceCache<BookSourceData, BookSourceField> {
    constructor(store: Pick<LocalStore, "get" | "set">, now: () => number) {
        super(store, now, BOOK_SOURCES);
    }
}
