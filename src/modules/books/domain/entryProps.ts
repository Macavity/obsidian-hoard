import { HISTORY_PROP, formatHistoryLine, readHistory } from "../../../shared/domain/history";
import { isRecord } from "../../../shared/util/isRecord";
import type { BookEntry } from "./model";

/** Property names of a book note. Constants only; the order of `bookToProps` is the order of a new note. */
export const BOOK_PROPS = {
    name: "Name",
    status: "Status",
    rating: "Rating",
    favorite: "Favorite",
    dateFavorited: "Date Favorited",
    pagesRead: "Pages Read",
    totalPages: "Total Pages",
    dateStarted: "Date Started",
    dateFinished: "Date Finished",
    dateAdded: "Date Added",
    dateModified: "Date Modified",
    lastRead: "Last Read",
    releaseDate: "Release Date",
    url: "URL",
    cover: "Cover",
    category: "Category",
    platform: "Platform",
    author: "Author",
    isbn: "ISBN",
    openLibraryId: "Open Library ID",
    history: HISTORY_PROP,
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

/** An ISBN without hyphens and spaces; a number written without quotes reads as its digits. */
const readIsbn = (v: unknown): string => text(v).replace(/[-\s]/g, "");

/** A list of texts; a single value is one element, an element that is no text or is blank is dropped. */
function readTexts(v: unknown): string[] {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    return items.flatMap((item) => text(item).trim() || []);
}

/** The file name part of an id: `Books/Dune` → `Dune`. */
const fileNameOf = (id: string): string => id.slice(id.lastIndexOf("/") + 1);

/**
 * A book from its note's properties. Never throws: a missing or unreadable value costs only its own field, which
 * gets its default. The status is read as stored; derived Progress is never read back.
 */
export function bookFromProps(id: string, props: unknown): BookEntry {
    const p = isRecord(props) ? props : {};
    const t = (key: string): string => text(p[key]);
    return {
        id,
        name: t(BOOK_PROPS.name) || fileNameOf(id),
        status: t(BOOK_PROPS.status) || DEFAULT_STATUS,
        rating: finite(p[BOOK_PROPS.rating]),
        dateStarted: t(BOOK_PROPS.dateStarted),
        dateFinished: t(BOOK_PROPS.dateFinished),
        dateAdded: t(BOOK_PROPS.dateAdded),
        dateModified: t(BOOK_PROPS.dateModified),
        releaseDate: t(BOOK_PROPS.releaseDate),
        url: t(BOOK_PROPS.url),
        cover: t(BOOK_PROPS.cover),
        category: readTexts(p[BOOK_PROPS.category]),
        platform: readTexts(p[BOOK_PROPS.platform]),
        favorite: p[BOOK_PROPS.favorite] === true,
        dateFavorited: t(BOOK_PROPS.dateFavorited),
        author: readTexts(p[BOOK_PROPS.author]),
        isbn: readIsbn(p[BOOK_PROPS.isbn]),
        openLibraryId: t(BOOK_PROPS.openLibraryId),
        pagesRead: count(p[BOOK_PROPS.pagesRead]),
        totalPages: count(p[BOOK_PROPS.totalPages]),
        lastRead: t(BOOK_PROPS.lastRead),
        history: readHistory(p[BOOK_PROPS.history]),
    };
}

/** `{ key: value }` when the value is non-empty, else `{}`. */
function optional(key: string, value: string | readonly unknown[]): Record<string, unknown> {
    return value.length > 0 ? { [key]: value } : {};
}

/**
 * The properties of a book note in the order of a new note. Always present: Name, Status, Rating, Pages Read,
 * Total Pages, the four dates (empty as null). Present only with a value: Favorite with Date Favorited, Last Read,
 * Release Date, Cover, URL, Category, Platform, Author, ISBN, Open Library ID, History. Progress is derived, never written.
 */
export function bookToProps(entry: BookEntry): Record<string, unknown> {
    return {
        [BOOK_PROPS.name]: entry.name,
        [BOOK_PROPS.status]: entry.status,
        [BOOK_PROPS.rating]: entry.rating,
        ...(entry.favorite ? { [BOOK_PROPS.favorite]: true, ...optional(BOOK_PROPS.dateFavorited, entry.dateFavorited) } : {}),
        [BOOK_PROPS.pagesRead]: entry.pagesRead,
        [BOOK_PROPS.totalPages]: entry.totalPages,
        [BOOK_PROPS.dateStarted]: entry.dateStarted || null,
        [BOOK_PROPS.dateFinished]: entry.dateFinished || null,
        [BOOK_PROPS.dateAdded]: entry.dateAdded,
        [BOOK_PROPS.dateModified]: entry.dateModified,
        ...optional(BOOK_PROPS.lastRead, entry.lastRead),
        ...optional(BOOK_PROPS.releaseDate, entry.releaseDate),
        ...optional(BOOK_PROPS.cover, entry.cover),
        ...optional(BOOK_PROPS.url, entry.url),
        ...optional(BOOK_PROPS.category, entry.category),
        ...optional(BOOK_PROPS.platform, entry.platform),
        ...optional(BOOK_PROPS.author, entry.author),
        ...optional(BOOK_PROPS.isbn, entry.isbn),
        ...optional(BOOK_PROPS.openLibraryId, entry.openLibraryId),
        ...optional(BOOK_PROPS.history, entry.history.map(formatHistoryLine)),
    };
}
