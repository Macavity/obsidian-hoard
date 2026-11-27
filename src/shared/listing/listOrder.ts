const DAY_MS = 86400000;

export type SortDir = "asc" | "desc";
export interface SortChoice {
    key: string;
    dir: SortDir;
    /** null: no second criterion. */
    secondKey: string | null;
    secondDir: SortDir;
}

/**
 * Compares two numbers where 0 means "not set": unset always sorts after every real value,
 * whatever the direction (un-rated stays below every rating, untracked below every playtime).
 */
export function compareUnsetLast(a: number, b: number, dir: SortDir): number {
    if (a === 0 && b === 0) return 0;
    if (a === 0) return 1;
    if (b === 0) return -1;
    return dir === "asc" ? a - b : b - a;
}

/** Position in `order`, first to last; values not in the list sort after all listed ones. */
export function compareByOrder(a: string, b: string, order: readonly string[]): number {
    const ai = order.indexOf(a);
    const bi = order.indexOf(b);
    return (ai === -1 ? order.length : ai) - (bi === -1 ? order.length : bi);
}

/** First comparator decides; the second (if any) breaks ties. */
export function compareTwoLevel<T>(
    first: (a: T, b: T) => number,
    second: ((a: T, b: T) => number) | null,
): (a: T, b: T) => number {
    return (a, b) => first(a, b) || (second ? second(a, b) : 0);
}

/** Released 0 to 7 days before `today` (both YYYY-MM-DD; the Watchlist "Recently arrived" rule). */
export function isRecentlyReleased(releaseDate: string, today: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) return false;
    const diffDays = (Date.parse(today) - Date.parse(releaseDate)) / DAY_MS;
    return diffDays >= 0 && diffDays <= 7;
}

/** A parsed date or timestamp in ms; 0 when empty or invalid, which the unset-last comparators read as "none". */
export const timeOf = (date: string): number => Date.parse(date) || 0;

export type Compare<T> = (a: T, b: T) => number;

/** A sort key's comparator for a direction; `ctx` is what it may depend on beyond the two items. */
export type MakeCompare<T, C> = (dir: SortDir, ctx: C) => Compare<T>;

/** Plain numeric order; the direction flips it, unset values included. */
export const byNumber =
    <T, C>(value: (item: T, ctx: C) => number): MakeCompare<T, C> =>
    (dir, ctx) =>
    (a, b) =>
        (dir === "asc" ? 1 : -1) * (value(a, ctx) - value(b, ctx));

/** Numeric order where 0 means "not set" and sorts last in both directions. */
export const unsetLast =
    <T, C>(value: (item: T, ctx: C) => number): MakeCompare<T, C> =>
    (dir, ctx) =>
    (a, b) =>
        compareUnsetLast(value(a, ctx), value(b, ctx), dir);

/** Order by name; the direction flips it. */
export const byName =
    <T extends { name: string }, C>(): MakeCompare<T, C> =>
    (dir) =>
    (a, b) =>
        (dir === "asc" ? 1 : -1) * a.name.localeCompare(b.name);

/** 1-based place of the status in `statuses`; 0 for an unknown one, which the unset-last order puts last. */
export const statusRank = (statuses: readonly string[], status: string): number => statuses.indexOf(status) + 1;

/** The order of a sort choice over a table of comparators; the second criterion only breaks ties. An unknown key orders nothing. */
export function choiceComparator<T, C>(comparators: Readonly<Record<string, MakeCompare<T, C>>>, choice: SortChoice, ctx: C): Compare<T> {
    const of = (key: string | null, dir: SortDir): Compare<T> | null =>
        key !== null && Object.hasOwn(comparators, key) ? (comparators[key]?.(dir, ctx) ?? null) : null;
    return compareTwoLevel(of(choice.key, choice.dir) ?? (() => 0), of(choice.secondKey, choice.secondDir));
}

/** `compare`, with ties broken by title (ignoring case), then by id, so equal items keep a stable place. */
export function withTitleTie<T extends { id: string; name: string }>(compare: Compare<T>): Compare<T> {
    return (a, b) => compare(a, b) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
