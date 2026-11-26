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
