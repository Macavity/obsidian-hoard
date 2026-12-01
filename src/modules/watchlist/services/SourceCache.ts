import type { RatingKind, SourceRating } from "../../../shared/api/mediaTypes";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import { readList, readOptionalNumber, readRecord, readString, readStringList } from "../../../shared/domain/read";
import { DeviceSourceCache, type SourceCacheSpec } from "../../../shared/services/SourceCache";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { emptySourceData, type SourceData, type SourceField } from "../domain/sourceData";

const DAY = 24 * 60 * 60_000;
const RATING_KINDS: readonly RatingKind[] = ["imdb", "rt", "mal"];

function readRating(v: unknown): SourceRating | undefined {
    const r = readRecord(v);
    const kind = RATING_KINDS.find((k) => k === r.kind);
    const value = readOptionalNumber(r.value);
    if (!kind || value === undefined) return undefined;
    return { kind, value, votes: readOptionalNumber(r.votes) ?? 0 };
}

/** A stored collection; null when broken or left with fewer than two parts, as the gateway never answers with one. */
function readCollection(v: unknown): TmdbCollection | null {
    const r = readRecord(v);
    const id = readOptionalNumber(r.id);
    if (id === undefined || id <= 0) return null;
    const parts = readList(r.parts, (p) => {
        const part = readRecord(p);
        const tmdbId = readOptionalNumber(part.tmdbId);
        if (tmdbId === undefined || tmdbId <= 0) return undefined;
        return { tmdbId, title: readString(part.title), releaseDate: readString(part.releaseDate), posterUrl: readString(part.posterUrl) };
    });
    if (parts.length < 2) return null;
    return { id, name: readString(r.name), overview: readString(r.overview), posterUrl: readString(r.posterUrl), parts };
}

function readData(v: unknown): SourceData {
    const r = readRecord(v);
    return {
        director: readStringList(r.director),
        cast: readStringList(r.cast),
        studio: readStringList(r.studio),
        trailer: readString(r.trailer),
        ratings: readList(r.ratings, readRating),
        ratingsAt: readOptionalNumber(r.ratingsAt) ?? 0,
        collection: readCollection(r.collection),
    };
}

/** The watchlist's slice of the device store; poster, seasons and their dates live in the note, so only their checks count. */
const WATCHLIST_SOURCES: SourceCacheSpec<SourceData, SourceField> = {
    storeKey: "sources",
    fields: ["poster", "seasons", "seasonDates", "credits", "studio", "trailer", "rating", "collection"],
    empty: emptySourceData,
    read: readData,
    has: {
        credits: (d) => d.director.length > 0 || d.cast.length > 0,
        studio: (d) => d.studio.length > 0,
        trailer: (d) => d.trailer !== "",
    },
    okHolds: { seasons: 30 * DAY, seasonDates: 30 * DAY, collection: 30 * DAY },
    expiring: { rating: { fetchedAt: (d) => d.ratingsAt, maxAge: 30 * DAY } },
};

/** The watchlist's source cache: credits, studio and trailer are final once found, the rating and a found seasons, dates or collection check are due again after 30 days. */
export class SourceCache extends DeviceSourceCache<SourceData, SourceField> {
    constructor(store: Pick<LocalStore, "get" | "set">, now: () => number) {
        super(store, now, WATCHLIST_SOURCES);
    }
}
