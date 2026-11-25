import { isRecord } from "../../../shared/util/isRecord";
import { MAX_EPISODE, formatRange, parseRange } from "./episodeRange";
import type { Season, WatchEntry, WatchType } from "./model";
import { progressPercent, totalEpisodes } from "./progress";

/** Property names of an entry note. Constants only; the order of `entryToProps` is the order of a new note. */
export const PROPS = {
    name: "Name",
    type: "Type",
    status: "Status",
    priority: "Priority",
    rating: "Rating",
    progress: "Progress",
    totalEpisodes: "Total Episodes",
    runtime: "Runtime",
    dateStarted: "Date Started",
    dateFinished: "Date Finished",
    dateAdded: "Date Added",
    dateModified: "Date Modified",
    releaseDate: "Release Date",
    url: "URL",
    cover: "Cover",
    seasons: "Seasons",
} as const;

/** Field names of a season object. */
const SEASON_PROPS = {
    name: "Name",
    episodes: "Episodes",
    watched: "Watched",
    skipped: "Skipped",
    releaseDate: "Release Date",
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
    };
}

const outOfBounds = (s: Season): boolean => s.episodes > MAX_EPISODE || s.skipped.some((n) => n > s.episodes);

/** One implicit "Season 1" from `Total Episodes`, for a series note without a season list. */
function implicitSeason(v: unknown): Season[] {
    const episodes = readCount(v);
    if (!episodes || episodes > MAX_EPISODE) return [];
    return [{ name: "Season 1", episodes, watched: [], skipped: [], releaseDate: "" }];
}

/**
 * Seasons of a series or anime. A missing or empty list falls back to `Total Episodes`; an element without
 * name or count is dropped; a count above the limit or a skip beyond its season makes the whole list unreadable.
 */
function readSeasons(props: Record<string, unknown>): Season[] {
    const raw = props[PROPS.seasons];
    if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) {
        return implicitSeason(props[PROPS.totalEpisodes]);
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
        releaseDate: text(PROPS.releaseDate),
        url: text(PROPS.url),
        cover: text(PROPS.cover),
        seasons: type === "Movie" ? [] : readSeasons(p),
    };
}

/** `{ key: value }` when the value is non-empty, else `{}`. */
function withValue(key: string, value: string | readonly unknown[]): Record<string, unknown> {
    return value.length > 0 ? { [key]: value } : {};
}

/** The fields of a season object in note order; Watched, Skipped and Release Date only with a value. */
export function seasonToProps(s: Season): Record<string, unknown> {
    return {
        [SEASON_PROPS.name]: s.name,
        [SEASON_PROPS.episodes]: s.episodes,
        ...withValue(SEASON_PROPS.watched, formatRange(s.watched)),
        ...withValue(SEASON_PROPS.skipped, formatRange(s.skipped)),
        ...withValue(SEASON_PROPS.releaseDate, s.releaseDate),
    };
}

/**
 * The properties of an entry's note in the order of a new note. Always present: Name, Type, Status, Rating,
 * Progress, Total Episodes (series and anime), Runtime, the four dates (empty as null). Present only with a
 * value: Priority (after Status), then Release Date, Cover, URL, Seasons. `today` decides which seasons count.
 */
export function entryToProps(entry: WatchEntry, today: string): Record<string, unknown> {
    const episodic = entry.type !== "Movie";
    return {
        [PROPS.name]: entry.name,
        [PROPS.type]: entry.type,
        [PROPS.status]: entry.status,
        ...withValue(PROPS.priority, entry.priority),
        [PROPS.rating]: entry.rating,
        [PROPS.progress]: progressPercent(entry, today),
        ...(episodic ? { [PROPS.totalEpisodes]: totalEpisodes(entry, today) } : {}),
        [PROPS.runtime]: entry.runtime,
        [PROPS.dateStarted]: entry.dateStarted || null,
        [PROPS.dateFinished]: entry.dateFinished || null,
        [PROPS.dateAdded]: entry.dateAdded,
        [PROPS.dateModified]: entry.dateModified,
        ...withValue(PROPS.releaseDate, entry.releaseDate),
        ...withValue(PROPS.cover, entry.cover),
        ...withValue(PROPS.url, entry.url),
        ...withValue(PROPS.seasons, episodic ? entry.seasons.map(seasonToProps) : []),
    };
}
