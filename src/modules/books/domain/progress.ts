import type { BookEntry, BookStatus } from "./model";

/** The two settings that drive the completion automation, shared with the watchlist. */
export interface BookRules {
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
}

const COMPLETED: BookStatus = "Completed";
const READING: BookStatus = "Reading";

/** 0–100: pages read over total, rounded, capped at 100; 0 for an unknown total. */
export function progressPercent(e: BookEntry): number {
    if (e.totalPages <= 0) return 0;
    return Math.min(100, Math.round((e.pagesRead / e.totalPages) * 100));
}

/** Auto-complete when the last page is read, reopen when progress falls below the total. */
function applyCompletion(e: BookEntry, rules: BookRules, today: string): BookEntry {
    const total = e.totalPages;
    if (rules.autoCompleteOnLastEpisode && total > 0 && e.pagesRead >= total) {
        const stamp = rules.setFinishDateAutomatically && !e.dateFinished;
        return { ...e, status: COMPLETED, dateFinished: stamp ? today : e.dateFinished };
    }
    if (e.status === COMPLETED && e.pagesRead < total) return { ...e, status: READING, dateFinished: "" };
    return e;
}

/** A whole number from 0, and not above `max` when that is above 0. */
function bounded(n: number, max: number): number {
    const low = Math.max(0, Math.floor(n));
    return max > 0 ? Math.min(low, max) : low;
}

/** Pages read as a form may save them: not above a known total. */
export const boundedPages = (read: number, total: number): number => bounded(read, total);

/** Sets the pages read, at least 0 and, with a known total, at most the total. */
export function setPagesRead(e: BookEntry, n: number, rules: BookRules, today: string): BookEntry {
    return applyCompletion({ ...e, pagesRead: bounded(n, e.totalPages) }, rules, today);
}

/** Sets the total pages (0 = unknown); pages read above a known total are cut down to it. */
export function setTotalPages(e: BookEntry, n: number, rules: BookRules, today: string): BookEntry {
    const totalPages = bounded(n, 0);
    return applyCompletion({ ...e, totalPages, pagesRead: bounded(e.pagesRead, totalPages) }, rules, today);
}

/** `after` with `Last Read` set to `now` when more pages are read than in `before` or it newly is Completed. */
export function stampRead(before: BookEntry, after: BookEntry, now: Date): BookEntry {
    const completed = after.status === COMPLETED && before.status !== COMPLETED;
    const rose = after.pagesRead > before.pagesRead;
    return completed || rose ? { ...after, lastRead: now.toISOString() } : after;
}

/** A status picked by hand: progress stays, newly Completed stamps `Last Read`. */
export function changeStatus(e: BookEntry, status: BookStatus, now: Date): BookEntry {
    return stampRead(e, { ...e, status }, now);
}
