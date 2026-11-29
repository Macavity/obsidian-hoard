import { readOptionalNumber, readRecord, readString, readStringList } from "../../../shared/domain/read";
import { DeviceSourceCache, type SourceCacheSpec } from "../../../shared/services/SourceCache";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { emptyBookSourceData, type BookSourceData, type BookSourceField } from "../domain/sourceData";

const count = (v: unknown): number => {
    const n = readOptionalNumber(v) ?? 0;
    return Number.isInteger(n) && n > 0 ? n : 0;
};

function readData(v: unknown): BookSourceData {
    const r = readRecord(v);
    return {
        authors: readStringList(r.authors),
        year: readString(r.year),
        coverUrl: readString(r.coverUrl),
        pages: count(r.pages),
        isbns: readStringList(r.isbns),
        url: readString(r.url),
    };
}

/** The books' slice of the device store. The cover lives in the note, so only its check counts. */
const BOOK_SOURCES: SourceCacheSpec<BookSourceData, BookSourceField> = {
    storeKey: "bookSources",
    fields: ["details", "cover"],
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
