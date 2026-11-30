import { applyCompletion, boundedCount, type CompletionRules, type Progress } from "../../../shared/domain/progress";
import type { BookEntry, BookStatus } from "./model";

/** The two settings that drive the completion automation, shared with the watchlist. */
export type BookRules = CompletionRules;

const READING: BookStatus = "Reading";

/** Pages read over total pages (0 = unknown). */
export const bookProgress = (e: BookEntry): Progress => ({ read: e.pagesRead, total: e.totalPages });

/** Auto-complete when the last page is read, reopen when progress falls below the total. */
const completed = (e: BookEntry, rules: BookRules, today: string): BookEntry => applyCompletion(e, bookProgress(e), rules, today, READING);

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
