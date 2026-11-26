import type { SortChoice, SortDir } from "../../../design-system/SortPopover";
import { compareByOrder, compareTwoLevel, compareUnsetLast } from "../../../shared/listing/listOrder";
import { WATCH_STATUSES, type WatchEntry } from "./model";
import { progressPercent, remainingMinutes, watchedMinutes } from "./progress";

export type SortKey =
    | "title"
    | "dateAdded"
    | "progress"
    | "rating"
    | "priority"
    | "started"
    | "status"
    | "dateWatched"
    | "timeLeft"
    | "timeWatched";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const SORT_KEYS: readonly { id: SortKey; defaultDir: SortDir }[] = [
    { id: "title", defaultDir: "asc" },
    { id: "dateAdded", defaultDir: "desc" },
    { id: "progress", defaultDir: "desc" },
    { id: "rating", defaultDir: "desc" },
    { id: "priority", defaultDir: "asc" },
    { id: "started", defaultDir: "asc" },
    { id: "status", defaultDir: "asc" },
    { id: "dateWatched", defaultDir: "desc" },
    { id: "timeLeft", defaultDir: "desc" },
    { id: "timeWatched", defaultDir: "desc" },
];

export const isSortKey = (key: unknown): key is SortKey => SORT_KEYS.some((k) => k.id === key);

/** What a comparator may depend on beyond the two entries. */
export interface SortContext {
    priorities: readonly string[];
    today: string;
}

type Compare = (a: WatchEntry, b: WatchEntry) => number;
type MakeCompare = (dir: SortDir, ctx: SortContext) => Compare;

/** A parsed date or timestamp in ms; 0 when empty or invalid, which the unset-last comparators read as "none". */
const timeOf = (date: string): number => Date.parse(date) || 0;

/** Plain numeric order; the direction flips it, unset values included. */
const byNumber =
    (value: (e: WatchEntry, ctx: SortContext) => number): MakeCompare =>
    (dir, ctx) =>
    (a, b) =>
        (dir === "asc" ? 1 : -1) * (value(a, ctx) - value(b, ctx));

/** Numeric order where 0 means "not set" and sorts last in both directions. */
const unsetLast =
    (value: (e: WatchEntry) => number): MakeCompare =>
    (dir) =>
    (a, b) =>
        compareUnsetLast(value(a), value(b), dir);

/** 1-based place in the fixed status order; 0 for an unknown status, which therefore sorts last. */
const statusRank = (e: WatchEntry): number => WATCH_STATUSES.findIndex((s) => s === e.status) + 1;

const COMPARATORS: Record<SortKey, MakeCompare> = {
    title: (dir) => (a, b) => (dir === "asc" ? 1 : -1) * a.name.localeCompare(b.name),
    dateAdded: byNumber((e) => timeOf(e.dateAdded)),
    progress: byNumber((e, ctx) => progressPercent(e, ctx.today)),
    rating: unsetLast((e) => e.rating),
    // the settings order decides; the direction does not apply
    priority: (_dir, ctx) => (a, b) => compareByOrder(a.priority, b.priority, ctx.priorities),
    started: unsetLast((e) => timeOf(e.dateStarted)),
    status: unsetLast(statusRank),
    dateWatched: unsetLast((e) => timeOf(e.dateFinished)),
    timeLeft: byNumber((e, ctx) => remainingMinutes(e, ctx.today)),
    timeWatched: byNumber((e, ctx) => watchedMinutes(e, ctx.today)),
};

function comparatorFor(key: string | null, dir: SortDir, ctx: SortContext): Compare | null {
    return isSortKey(key) ? COMPARATORS[key](dir, ctx) : null;
}

/** The order of a sort choice; the second criterion only breaks ties. An unknown key orders nothing. */
export function entryComparator(choice: SortChoice, ctx: SortContext): (a: WatchEntry, b: WatchEntry) => number {
    const first = comparatorFor(choice.key, choice.dir, ctx) ?? (() => 0);
    return compareTwoLevel(first, comparatorFor(choice.secondKey, choice.secondDir, ctx));
}

/** `compare`, with ties broken by title (ignoring case), then by id, so equal entries keep a stable place. */
export function withTitleTie(compare: (a: WatchEntry, b: WatchEntry) => number): (a: WatchEntry, b: WatchEntry) => number {
    return (a, b) => compare(a, b) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
