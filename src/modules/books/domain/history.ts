import { MAX_EPISODE, numbersBetween } from "../../../shared/domain/episodeRange";
import type { HistoryChange, ProgressDetail } from "../../../shared/domain/history";
import type { BookEntry } from "./model";

const PAGES = "p";

const pages = (nums: number[]): ProgressDetail => ({ counts: nums.length > 0 ? { [PAGES]: nums } : {}, names: [] });

/** The pages between the counters, cut at the maximum: `added` on a rise, `removed` on a fall. */
function pageChange(before: BookEntry, after: BookEntry): HistoryChange | undefined {
    const rose = numbersBetween(before.pagesRead + 1, Math.min(after.pagesRead, MAX_EPISODE));
    const fell = numbersBetween(after.pagesRead + 1, Math.min(before.pagesRead, MAX_EPISODE));
    if (rose.length === 0 && fell.length === 0) return undefined;
    return { action: "read", added: pages(rose), removed: pages(fell) };
}

/** What an edit changed that the history records: read progress, status, rating. */
export function bookHistoryOf(before: BookEntry, after: BookEntry): HistoryChange[] {
    const changes: HistoryChange[] = [];
    const read = pageChange(before, after);
    if (read) changes.push(read);
    if (before.status !== after.status) changes.push({ action: "status", from: before.status, to: after.status });
    if (before.rating !== after.rating) changes.push({ action: "rating", value: after.rating });
    return changes;
}
