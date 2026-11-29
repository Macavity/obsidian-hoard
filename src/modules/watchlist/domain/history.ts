import type { HistoryChange } from "../../../shared/domain/history";
import type { WatchEntry } from "./model";

const EMPTY: readonly number[] = [];

/** The episodes of `a` that `b` lacks. */
const minus = (a: readonly number[], b: readonly number[]): number[] => a.filter((n) => !b.includes(n));

/**
 * What an edit changed that the history records: ticked episodes per season (`S1`, …), status, rating.
 * A film records no episodes: a series that becomes one keeps its seasons in the note, so nothing was taken back.
 */
export function watchHistoryOf(before: WatchEntry, after: WatchEntry): HistoryChange[] {
    const changes: HistoryChange[] = [];
    const added: Record<string, number[]> = {};
    const removed: Record<string, number[]> = {};
    const count = Math.max(before.seasons.length, after.seasons.length);
    for (let i = 0; i < count; i++) {
        const was = before.seasons[i]?.watched ?? EMPTY;
        const is = after.seasons[i]?.watched ?? EMPTY;
        const label = `S${i + 1}`;
        added[label] = minus(is, was);
        removed[label] = minus(was, is);
    }
    const any = (counts: Record<string, number[]>): boolean => Object.values(counts).some((n) => n.length > 0);
    if (after.type !== "Movie" && (any(added) || any(removed))) {
        changes.push({ action: "watched", added: { counts: added, names: [] }, removed: { counts: removed, names: [] } });
    }
    if (before.status !== after.status) changes.push({ action: "status", from: before.status, to: after.status });
    if (before.rating !== after.rating) changes.push({ action: "rating", value: after.rating });
    return changes;
}
