import { MAX_EPISODE, formatRange, parseRange } from "../../../shared/domain/episodeRange";
import { HISTORY_PROP, formatHistoryLine, readHistory } from "../../../shared/domain/history";
import { isRecord } from "../../../shared/util/isRecord";
import type { Season, WatchEntry, WatchType } from "./model";

/** Property names of an entry note. Constants only; the order of `entryToProps` is the order of a new note. */
export const PROPS = {
    name: "Name",
    type: "Type",
    status: "Status",
    priority: "Priority",
    rating: "Rating",
    favorite: "Favorite",
    dateFavorited: "Date Favorited",
    runtime: "Runtime",
    dateStarted: "Date Started",
    dateFinished: "Date Finished",
    dateAdded: "Date Added",
    dateModified: "Date Modified",
    lastWatched: "Last Watched",
    releaseDate: "Release Date",
    url: "URL",
    cover: "Cover",
    category: "Category",
    platform: "Platform",
    imdbId: "IMDb ID",
    tmdbId: "TMDB ID",
    malId: "MAL ID",
    director: "Director",
    cast: "Cast",
    studio: "Studio",
    trailer: "Trailer",
    communityRating: "Community Rating",
    addedDirector: "Added Director",
    addedCast: "Added Cast",
    seasons: "Seasons",
    seasonsLocked: "Seasons Locked",
    history: HISTORY_PROP,
} as const;

/** Field names of a season object. */
const SEASON_PROPS = {
    name: "Name",
    episodes: "Episodes",
    watched: "Watched",
    skipped: "Skipped",
    releaseDate: "Release Date",
    malId: "MAL ID",
} as const;

const DEFAULT_STATUS = "Plan to watch";

/** A text value; one written as a number reads as its text. Anything else is undefined. */
function readText(v: unknown): string | undefined {
    if (typeof v === "string") return v;
    return typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
}

/** A finite number, or undefined. */
function readNum(v: unknown): number | undefined {
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** An episode count: a whole number from 0, or undefined. */
function readCount(v: unknown): number | undefined {
    const n = readNum(v);
    return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** A whole number above 0, written as a number or as digits; anything else is undefined. */
function readId(v: unknown): number | undefined {
    const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : readNum(v);
    return n !== undefined && Number.isInteger(n) && n > 0 ? n : undefined;
}

/** A list of texts; a single value is one element, an element that is no text or is blank is dropped. */
function readList(v: unknown): string[] {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    return items.flatMap((item) => readText(item)?.trim() || []);
}

/** A range text field; missing or unreadable is no episodes. */
function readRangeField(v: unknown): number[] {
    const text = readText(v);
    return (text === undefined ? undefined : parseRange(text)) ?? [];
}

/** One element of the Seasons list; undefined when it lacks a name or a count. */
export function readSeason(v: unknown): Season | undefined {
    if (!isRecord(v)) return undefined;
    const name = readText(v[SEASON_PROPS.name]);
    const episodes = readCount(v[SEASON_PROPS.episodes]);
    if (!name || episodes === undefined) return undefined;
    return {
        name,
        episodes,
        watched: readRangeField(v[SEASON_PROPS.watched]),
        skipped: readRangeField(v[SEASON_PROPS.skipped]),
        releaseDate: readText(v[SEASON_PROPS.releaseDate]) ?? "",
        malId: readId(v[SEASON_PROPS.malId]) ?? 0,
    };
}

const outOfBounds = (s: Season): boolean => s.episodes > MAX_EPISODE || s.skipped.some((n) => n > s.episodes);

/**
 * Seasons of a series or anime. A missing or empty list means no seasons; an element without
 * name or count is dropped; a count above the limit or a skip beyond its season makes the whole list unreadable.
 */
function readSeasons(props: Record<string, unknown>): Season[] {
    const raw = props[PROPS.seasons];
    if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) {
        return [];
    }
    const items: unknown[] = Array.isArray(raw) ? raw : [];
    const seasons = items.flatMap((item) => readSeason(item) ?? []);
    return seasons.some(outOfBounds) ? [] : seasons;
}

/** The file name part of an id: `Series/Dark` → `Dark`. */
const fileNameOf = (id: string): string => id.slice(id.lastIndexOf("/") + 1);

/**
 * An entry from its note's properties. Never throws: a missing or unreadable value costs only its own field,
 * which gets its default. The type comes from the folder; the status is read as stored, never re-evaluated.
 */
export function entryFromProps(id: string, type: WatchType, props: unknown): WatchEntry {
    const p = isRecord(props) ? props : {};
    const text = (key: string): string => readText(p[key]) ?? "";
    return {
        id,
        name: text(PROPS.name) || fileNameOf(id),
        type,
        status: text(PROPS.status) || DEFAULT_STATUS,
        priority: text(PROPS.priority),
        rating: readNum(p[PROPS.rating]) ?? 0,
        runtime: readNum(p[PROPS.runtime]) ?? 0,
        dateStarted: text(PROPS.dateStarted),
        dateFinished: text(PROPS.dateFinished),
        dateAdded: text(PROPS.dateAdded),
        dateModified: text(PROPS.dateModified),
        lastWatched: text(PROPS.lastWatched),
        favorite: p[PROPS.favorite] === true,
        dateFavorited: text(PROPS.dateFavorited),
        releaseDate: text(PROPS.releaseDate),
        url: text(PROPS.url),
        cover: text(PROPS.cover),
        category: readList(p[PROPS.category]),
        platform: readList(p[PROPS.platform]),
        imdbId: text(PROPS.imdbId),
        tmdbId: readId(p[PROPS.tmdbId]) ?? 0,
        malId: readId(p[PROPS.malId]) ?? 0,
        director: readList(p[PROPS.director]),
        cast: readList(p[PROPS.cast]),
        studio: readList(p[PROPS.studio]),
        trailer: text(PROPS.trailer),
        communityRating: readNum(p[PROPS.communityRating]) ?? 0,
        addedDirector: readList(p[PROPS.addedDirector]),
        addedCast: readList(p[PROPS.addedCast]),
        seasons: type === "Movie" ? [] : readSeasons(p),
        seasonsLocked: type !== "Movie" && p[PROPS.seasonsLocked] === true,
        history: readHistory(p[PROPS.history]),
    };
}

/** `{ key: value }` when the number is above 0, else `{}`. */
function withNumber(key: string, value: number): Record<string, unknown> {
    return value > 0 ? { [key]: value } : {};
}

/** `{ key: value }` when the value is non-empty, else `{}`. */
function withValue(key: string, value: string | readonly unknown[]): Record<string, unknown> {
    return value.length > 0 ? { [key]: value } : {};
}

/** The fields of a season object in note order; Watched, Skipped, Release Date and MAL ID only with a value. */
export function seasonToProps(s: Season): Record<string, unknown> {
    return {
        [SEASON_PROPS.name]: s.name,
        [SEASON_PROPS.episodes]: s.episodes,
        ...withValue(SEASON_PROPS.watched, formatRange(s.watched)),
        ...withValue(SEASON_PROPS.skipped, formatRange(s.skipped)),
        ...withValue(SEASON_PROPS.releaseDate, s.releaseDate),
        ...(s.malId > 0 ? { [SEASON_PROPS.malId]: s.malId } : {}),
    };
}

/**
 * The properties of an entry's note in the order of a new note. Always present: Name, Type, Status, Rating,
 * Runtime, the four dates (empty as null). Present only with a
 * value: Priority (after Status), Favorite with Date Favorited (after Rating), Last Watched, then Release Date, Cover, URL, Category, Platform, source ids, credit overrides, Seasons, Seasons Locked. Progress and totals are derived, never written.
 */
export function entryToProps(entry: WatchEntry): Record<string, unknown> {
    const episodic = entry.type !== "Movie";
    return {
        [PROPS.name]: entry.name,
        [PROPS.type]: entry.type,
        [PROPS.status]: entry.status,
        ...withValue(PROPS.priority, entry.priority),
        [PROPS.rating]: entry.rating,
        ...(entry.favorite ? { [PROPS.favorite]: true, ...withValue(PROPS.dateFavorited, entry.dateFavorited) } : {}),
        [PROPS.runtime]: entry.runtime,
        [PROPS.dateStarted]: entry.dateStarted || null,
        [PROPS.dateFinished]: entry.dateFinished || null,
        [PROPS.dateAdded]: entry.dateAdded,
        [PROPS.dateModified]: entry.dateModified,
        ...withValue(PROPS.lastWatched, entry.lastWatched),
        ...withValue(PROPS.releaseDate, entry.releaseDate),
        ...withValue(PROPS.cover, entry.cover),
        ...withValue(PROPS.url, entry.url),
        ...withValue(PROPS.category, entry.category),
        ...withValue(PROPS.platform, entry.platform),
        ...withValue(PROPS.imdbId, entry.imdbId),
        ...withNumber(PROPS.tmdbId, entry.tmdbId),
        ...withNumber(PROPS.malId, entry.malId),
        ...withValue(PROPS.director, entry.director),
        ...withValue(PROPS.cast, entry.cast),
        ...withValue(PROPS.studio, entry.studio),
        ...withValue(PROPS.trailer, entry.trailer),
        ...withNumber(PROPS.communityRating, entry.communityRating),
        ...withValue(PROPS.addedDirector, entry.addedDirector),
        ...withValue(PROPS.addedCast, entry.addedCast),
        ...withValue(PROPS.seasons, episodic ? entry.seasons.map(seasonToProps) : []),
        ...(episodic && entry.seasonsLocked ? { [PROPS.seasonsLocked]: true } : {}),
        ...withValue(PROPS.history, entry.history.map(formatHistoryLine)),
    };
}
