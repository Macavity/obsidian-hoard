import type { EntryBase } from "./entry";

/** The two settings that drive the completion automation of a read-over-total progress. */
export interface CompletionRules {
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
}

/** The same status name for every owner. */
const COMPLETED = "Completed";

/** A whole number from 0, and not above `max` when that is above 0. */
export function boundedCount(n: number, max: number): number {
    const low = Math.max(0, Math.floor(n));
    return max > 0 ? Math.min(low, max) : low;
}

/**
 * Auto-complete when `read` reaches a known `total` (stamping the finish date when the rules say so and none is set),
 * reopen as `reopened` with no finish date when a completed entry falls below the total.
 */
export function applyCompletion<E extends EntryBase>(e: E, progress: { read: number; total: number }, rules: CompletionRules, today: string, reopened: string): E {
    const { read, total } = progress;
    if (rules.autoCompleteOnLastEpisode && total > 0 && read >= total) {
        const stamp = rules.setFinishDateAutomatically && !e.dateFinished;
        return { ...e, status: COMPLETED, dateFinished: stamp ? today : e.dateFinished };
    }
    if (e.status === COMPLETED && read < total) return { ...e, status: reopened, dateFinished: "" };
    return e;
}

/** `after` with `lastRead` set to `now` when `rose` (more is read than in `before`) or it newly is Completed. */
export function stampLastRead<E extends EntryBase & { lastRead: string }>(before: E, after: E, rose: boolean, now: Date): E {
    const completed = after.status === COMPLETED && before.status !== COMPLETED;
    return completed || rose ? { ...after, lastRead: now.toISOString() } : after;
}
