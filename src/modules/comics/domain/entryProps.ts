import { isRecord } from "../../../shared/util/isRecord";
import type { ComicEntry, Volume } from "./model";
import { progressPercent, readCount, totalCount, trackingMode } from "./progress";

/** Property names of a comic note. Constants only; the order of `comicToProps` is the order of a new note. */
export const COMIC_PROPS = {
    name: "Name",
    status: "Status",
    rating: "Rating",
    favorite: "Favorite",
    dateFavorited: "Date Favorited",
    progress: "Progress",
    chaptersRead: "Chapters Read",
    totalChapters: "Total Chapters",
    volumesRead: "Volumes Read",
    totalVolumes: "Total Volumes",
    dateStarted: "Date Started",
    dateFinished: "Date Finished",
    dateAdded: "Date Added",
    dateModified: "Date Modified",
    lastRead: "Last Read",
    releaseDate: "Release Date",
    url: "URL",
    cover: "Cover",
    category: "Category",
    author: "Author",
    malId: "MAL ID",
    comicVineId: "Comic Vine ID",
    wikidataId: "Wikidata ID",
    volumes: "Volumes",
} as const;

/** Field names of a volume object. */
const VOLUME_PROPS = {
    name: "Name",
    read: "Read",
    releaseDate: "Release Date",
} as const;

const DEFAULT_STATUS = "Plan to read";

/** A text value; one written as a number reads as its text. Anything else is ''. */
function text(v: unknown): string {
    if (typeof v === "string") return v;
    return typeof v === "number" && Number.isFinite(v) ? String(v) : "";
}

/** A finite number, else 0. */
const finite = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** A whole number from 0, else 0. */
function count(v: unknown): number {
    const n = finite(v);
    return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** A whole number above 0, written as a number or as digits; anything else is 0. */
function sourceId(v: unknown): number {
    const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : finite(v);
    return Number.isInteger(n) && n > 0 ? n : 0;
}

/** A list of texts; a single value is one element, an element that is no text or is blank is dropped. */
export function readTexts(v: unknown): string[] {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    return items.flatMap((item) => text(item).trim() || []);
}

/** One element of the Volumes list; undefined when it has no name. Only boolean `true` is read. */
export function readVolume(v: unknown): Volume | undefined {
    if (!isRecord(v)) return undefined;
    const name = text(v[VOLUME_PROPS.name]);
    if (!name) return undefined;
    return { name, read: v[VOLUME_PROPS.read] === true, releaseDate: text(v[VOLUME_PROPS.releaseDate]) };
}

function readVolumes(v: unknown): Volume[] {
    const items: unknown[] = Array.isArray(v) ? v : [];
    return items.flatMap((item) => readVolume(item) ?? []);
}

/** The file name part of an id: `Comics/Berserk` → `Berserk`. */
const fileNameOf = (id: string): string => id.slice(id.lastIndexOf("/") + 1);

/**
 * A comic from its note's properties. Never throws: a missing or unreadable value costs only its own field, which
 * gets its default. The status is read as stored; derived counts and Progress are never read back.
 */
export function comicFromProps(id: string, props: unknown): ComicEntry {
    const p = isRecord(props) ? props : {};
    const t = (key: string): string => text(p[key]);
    return {
        id,
        name: t(COMIC_PROPS.name) || fileNameOf(id),
        status: t(COMIC_PROPS.status) || DEFAULT_STATUS,
        rating: finite(p[COMIC_PROPS.rating]),
        dateStarted: t(COMIC_PROPS.dateStarted),
        dateFinished: t(COMIC_PROPS.dateFinished),
        dateAdded: t(COMIC_PROPS.dateAdded),
        dateModified: t(COMIC_PROPS.dateModified),
        releaseDate: t(COMIC_PROPS.releaseDate),
        url: t(COMIC_PROPS.url),
        cover: t(COMIC_PROPS.cover),
        category: readTexts(p[COMIC_PROPS.category]),
        favorite: p[COMIC_PROPS.favorite] === true,
        dateFavorited: t(COMIC_PROPS.dateFavorited),
        author: readTexts(p[COMIC_PROPS.author]),
        malId: sourceId(p[COMIC_PROPS.malId]),
        comicVineId: sourceId(p[COMIC_PROPS.comicVineId]),
        wikidataId: t(COMIC_PROPS.wikidataId),
        chaptersRead: count(p[COMIC_PROPS.chaptersRead]),
        totalChapters: count(p[COMIC_PROPS.totalChapters]),
        volumes: readVolumes(p[COMIC_PROPS.volumes]),
        lastRead: t(COMIC_PROPS.lastRead),
    };
}

/** `{ key: value }` when the value is non-empty or a number above 0, else `{}`. */
function optional(key: string, value: string | number | readonly unknown[]): Record<string, unknown> {
    const present = typeof value === "number" ? value > 0 : value.length > 0;
    return present ? { [key]: value } : {};
}

/** The fields of a volume object in note order; Release Date only with a value. */
export function volumeToProps(v: Volume): Record<string, unknown> {
    return {
        [VOLUME_PROPS.name]: v.name,
        [VOLUME_PROPS.read]: v.read,
        ...optional(VOLUME_PROPS.releaseDate, v.releaseDate),
    };
}

/** The counters of the mode: chapters, or the volume counts with a chapter counter that is kept only when set. */
function countProps(e: ComicEntry, today: string): Record<string, unknown> {
    if (trackingMode(e) === "chapters") {
        return { [COMIC_PROPS.chaptersRead]: e.chaptersRead, [COMIC_PROPS.totalChapters]: e.totalChapters };
    }
    return {
        ...optional(COMIC_PROPS.chaptersRead, e.chaptersRead),
        ...optional(COMIC_PROPS.totalChapters, e.totalChapters),
        [COMIC_PROPS.volumesRead]: readCount(e, today),
        [COMIC_PROPS.totalVolumes]: totalCount(e, today),
    };
}

/**
 * The properties of a comic note in the order of a new note. Always present: Name, Status, Rating, Progress, the
 * counters of the mode, the four dates (empty as null). Present only with a value: Favorite with Date Favorited,
 * Last Read, Release Date, Cover, URL, Category, Author, source ids, Volumes. `today` decides which volumes count.
 */
export function comicToProps(entry: ComicEntry, today: string): Record<string, unknown> {
    return {
        [COMIC_PROPS.name]: entry.name,
        [COMIC_PROPS.status]: entry.status,
        [COMIC_PROPS.rating]: entry.rating,
        ...(entry.favorite ? { [COMIC_PROPS.favorite]: true, ...optional(COMIC_PROPS.dateFavorited, entry.dateFavorited) } : {}),
        [COMIC_PROPS.progress]: progressPercent(entry, today),
        ...countProps(entry, today),
        [COMIC_PROPS.dateStarted]: entry.dateStarted || null,
        [COMIC_PROPS.dateFinished]: entry.dateFinished || null,
        [COMIC_PROPS.dateAdded]: entry.dateAdded,
        [COMIC_PROPS.dateModified]: entry.dateModified,
        ...optional(COMIC_PROPS.lastRead, entry.lastRead),
        ...optional(COMIC_PROPS.releaseDate, entry.releaseDate),
        ...optional(COMIC_PROPS.cover, entry.cover),
        ...optional(COMIC_PROPS.url, entry.url),
        ...optional(COMIC_PROPS.category, entry.category),
        ...optional(COMIC_PROPS.author, entry.author),
        ...optional(COMIC_PROPS.malId, entry.malId),
        ...optional(COMIC_PROPS.comicVineId, entry.comicVineId),
        ...optional(COMIC_PROPS.wikidataId, entry.wikidataId),
        ...optional(COMIC_PROPS.volumes, entry.volumes.map(volumeToProps)),
    };
}
