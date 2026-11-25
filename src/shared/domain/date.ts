/**
 * Date display and input. Stored dates are always ISO: date-only fields are `YYYY-MM-DD`, added and modified
 * are ISO timestamps. Only display and typed input follow the date format setting.
 */

export type DateFormat = "european" | "american" | "iso";

const FULL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_FIRST = /^\d{4}[/.-]\d{1,2}[/.-]\d{1,2}$/;

/** A Date's local calendar day as `YYYY-MM-DD`; never the UTC day. */
export function toIsoDate(date: Date): string {
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A stored `YYYY-MM-DD` in the given format; empty stays empty, anything else passes through untouched. */
export function formatDate(iso: string, pref: DateFormat): string {
    const m = FULL_DATE.exec(iso);
    if (!m) return iso;
    const [, y, mo, d] = m;
    if (pref === "iso") return `${y}-${mo}-${d}`;
    if (pref === "american") return `${mo}/${d}/${y}`;
    return `${d}/${mo}/${y}`;
}

/** Day, month and year in the order of the format. */
function orderedParts(parts: string[], pref: DateFormat): { d?: string; m?: string; y?: string } {
    const [a, b, c] = parts;
    if (pref === "iso") return { y: a, m: b, d: c };
    if (pref === "american") return { m: a, d: b, y: c };
    return { d: a, m: b, y: c };
}

/** The ISO date of the three parts, or undefined for a malformed or impossible date. */
function isoOf(d: string, m: string, y: string): string | undefined {
    if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) return undefined;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    // the Date constructor rolls Feb 31 over to March: verify the components instead of the range
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) return undefined;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/**
 * Typed input in the given format as `YYYY-MM-DD`. Separators `/`, `.` or `-`; exactly three parts in the
 * format's order; one- or two-digit day and month, four-digit year; impossible dates are rejected.
 */
export function parseDate(text: string, pref: DateFormat): string | undefined {
    const parts = text.trim().split(/[/.-]/);
    if (parts.length !== 3) return undefined;
    const { d, m, y } = orderedParts(parts, pref);
    if (d === undefined || m === undefined || y === undefined) return undefined;
    return isoOf(d, m, y);
}

/** Lenient input for release dates: year-first input reads as ISO, anything else in the given format. */
export function parseReleaseDate(text: string, pref: DateFormat): string | undefined {
    const trimmed = text.trim();
    return parseDate(trimmed, YEAR_FIRST.test(trimmed) ? "iso" : pref);
}

/** True when `iso` is a full `YYYY-MM-DD` date after `today` (also `YYYY-MM-DD`); today itself is not future. */
export function isFuture(iso: string, today: string): boolean {
    return FULL_DATE.test(iso) && iso > today;
}
