import type { WatchEntry } from "../domain/model";
import { percentOf } from "../../../shared/domain/progress";
import { countingEpisodes, remainingMinutes, watchedEpisodes, watchedMinutes, watchProgress } from "../domain/progress";

/** The figures of the detail view's statistics; times in minutes. */
export interface DetailStats {
    timeLeft: number;
    timeWatched: number;
    watched: number;
    /** Counting episodes; 0 for a film. */
    total: number;
    percent: number;
}

/**
 * The statistics of one entry: a completed series counts all its episodes as watched time while the episode
 * figures and the percentage still show what was ticked (detail view R3, R9).
 */
export function detailStats(e: WatchEntry, today: string): DetailStats {
    return {
        timeLeft: remainingMinutes(e, today),
        timeWatched: watchedMinutes(e, today),
        watched: watchedEpisodes(e, today),
        total: countingEpisodes(e, today),
        percent: percentOf(watchProgress(e, today)),
    };
}
