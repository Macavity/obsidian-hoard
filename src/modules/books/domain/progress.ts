import { applyCompletion, boundedCount, type CompletionRules, stampLastRead } from "../../../shared/domain/progress";
import type { BookEntry, BookStatus } from "./model";

/** The two settings that drive the completion automation, shared with the watchlist. */
export type BookRules = CompletionRules;

const READING: BookStatus = "Reading";

/** 0–100: pages read over total, rounded, capped at 100; 0 for an unknown total. */
export function progressPercent(e: BookEntry): number {
    if (e.totalPages <= 0) return 0;
    return Math.min(100, Math.round((e.pagesRead / e.totalPages) * 100));
}

/** Auto-complete when the last page is read, reopen when progress falls below the total. */
const completed = (e: BookEntry, rules: BookRules, today: string): BookEntry => applyCompletion(e, { read: e.pagesRead, total: e.totalPages }, rules, today, READING);

/** Pages read as a form may save them: not above a known total. */
export const boundedPages = (read: number, total: number): number => boundedCount(read, total);

/** Sets the pages read, at least 0 and, with a known total, at most the total. */
export function setPagesRead(e: BookEntry, n: number, rules: BookRules, today: string): BookEntry {
    return completed({ ...e, pagesRead: boundedCount(n, e.totalPages) }, rules, today);
}

/** Sets the total pages (0 = unknown); pages read above a known total are cut down to it. */
export function setTotalPages(e: BookEntry, n: number, rules: BookRules, today: string): BookEntry {
    const totalPages = boundedCount(n, 0);
    return completed({ ...e, totalPages, pagesRead: boundedCount(e.pagesRead, totalPages) }, rules, today);
}

/** `after` with `Last Read` set to `now` when more pages are read than in `before` or it newly is Completed. */
export function stampRead(before: BookEntry, after: BookEntry, now: Date): BookEntry {
    return stampLastRead(before, after, after.pagesRead > before.pagesRead, now);
}

/** A status picked by hand: progress stays, newly Completed stamps `Last Read`. */
export function changeStatus(e: BookEntry, status: BookStatus, now: Date): BookEntry {
    return stampRead(e, { ...e, status }, now);
}
