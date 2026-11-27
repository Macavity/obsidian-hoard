import { SOURCE_KINDS } from "../../../shared/api/comicTypes";
import { readOptionalNumber, readRecord, readString, readStringList } from "../../../shared/domain/read";
import { DeviceSourceCache, type SourceCacheSpec } from "../../../shared/services/SourceCache";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { emptyComicSourceData, type ComicSourceData, type ComicSourceField } from "../domain/sourceData";

const count = (v: unknown): number => {
    const n = readOptionalNumber(v) ?? 0;
    return Number.isInteger(n) && n > 0 ? n : 0;
};

function readData(v: unknown): ComicSourceData {
    const r = readRecord(v);
    return {
        author: readStringList(r.author),
        publisher: readString(r.publisher),
        kind: SOURCE_KINDS.find((k) => k === r.kind) ?? "",
        totalChapters: count(r.totalChapters),
        totalVolumes: count(r.totalVolumes),
        coverUrl: readString(r.coverUrl),
        releaseDate: readString(r.releaseDate),
        url: readString(r.url),
    };
}

/** The comics' slice of the device store. The cover lives in the note, so only its check counts. */
const COMIC_SOURCES: SourceCacheSpec<ComicSourceData, ComicSourceField> = {
    storeKey: "comicSources",
    fields: ["details", "cover"],
    empty: emptyComicSourceData,
    read: readData,
    has: {},
};

/** The comics' source cache, keyed by `mal-manga:`, `comicvine:` or `wikidata:`; a found answer is final. */
export class ComicSourceCache extends DeviceSourceCache<ComicSourceData, ComicSourceField> {
    constructor(store: Pick<LocalStore, "get" | "set">, now: () => number) {
        super(store, now, COMIC_SOURCES);
    }
}
