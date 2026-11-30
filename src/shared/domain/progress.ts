import type { EntryBase } from "./entry";

/** The two settings that drive the completion automation of a read-over-total progress. */
export interface CompletionRules {
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
}

/** The same status name for every owner. */
const COMPLETED = "Completed";

/** What an owner counts as done and as the whole; the shared math (percent, completion) works on this. */
export interface Progress {
    read: number;
    total: number;
}

/** 0–100: read over total, rounded, capped at 100; 0 for an unknown total. */
export function percentOf(p: Progress): number {
    if (p.total <= 0) return 0;
    return Math.min(100, Math.round((p.read / p.total) * 100));
}

/** A whole number from 0, and not above `max` when that is above 0. */
export function boundedCount(n: number, max: number): number {
    const low = Math.max(0, Math.floor(n));
    return max > 0 ? Math.min(low, max) : low;
}

/**
 * Auto-complete when `read` reaches a known `total` (stamping the finish date when the rules say so and none is set),
 * reopen as `reopened` with no finish date when a completed entry falls below the total.
 */
export function applyCompletion<E extends EntryBase>(e: E, progress: Progress, rules: CompletionRules, today: string, reopened: string): E {
    const { read, total } = progress;
    if (rules.autoCompleteOnLastEpisode && total > 0 && read >= total) {
        const stamp = rules.setFinishDateAutomatically && !e.dateFinished;
        return { ...e, status: COMPLETED, dateFinished: stamp ? today : e.dateFinished };
    }
    if (e.status === COMPLETED && read < total) return { ...e, status: reopened, dateFinished: "" };
    return e;
}

/**
 * `after` with its `field` (`lastRead`, `lastWatched`) set to `now` when `rose` (the owner's count of what is done
 * went up from `before`) or it newly is Completed. Taking back and every other change keep the stamp as it is.
 */
export function stampProgress<K extends string, E extends EntryBase & Record<K, string>>(field: K, before: E, after: E, rose: boolean, now: Date): E {
    const completed = after.status === COMPLETED && before.status !== COMPLETED;
    if (!completed && !rose) return after;
    const stamped: E = { ...after };
    stamped[field] = now.toISOString() as E[K];
    return stamped;
}
