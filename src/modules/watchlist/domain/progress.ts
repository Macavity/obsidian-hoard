import { isFuture } from "../../../shared/domain/date";
import { numbersBetween, sortedUnique } from "../../../shared/domain/episodeRange";
import type { Season, WatchEntry, WatchStatus } from "./model";

/** The two settings that drive the episode automation. */
export interface ProgressRules {
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
}

const COMPLETED: WatchStatus = "Completed";
/** Statuses whose unwatched episodes count as remaining time. */
const REMAINING_STATUSES: readonly string[] = ["Plan to watch", "Watching", "Dropped"] satisfies WatchStatus[];

/** A season counts once its own release date is not in the future. */
export const isReleased = (season: Season, today: string): boolean => !isFuture(season.releaseDate, today);

const released = (e: WatchEntry, today: string): Season[] => e.seasons.filter((s) => isReleased(s, today));

const sum = (nums: number[]): number => nums.reduce((a, b) => a + b, 0);

/** Watched numbers that are episodes of the season. */
const watchedIn = (s: Season): number => s.watched.filter((n) => n >= 1 && n <= s.episodes).length;

/** Episodes of all released seasons; derived, never edited. A film has none. */
export function totalEpisodes(entry: WatchEntry, today: string): number {
    return sum(released(entry, today).map((s) => s.episodes));
}

/** Episodes of all released seasons minus the skipped ones. */
export function countingEpisodes(entry: WatchEntry, today: string): number {
    return sum(released(entry, today).map((s) => Math.max(0, s.episodes - s.skipped.length)));
}

/** Watched episodes of all released seasons, each season counted from 1 to its episode count. */
export function watchedEpisodes(entry: WatchEntry, today: string): number {
    return sum(released(entry, today).map(watchedIn));
}

/** 0–100. A film is 100 once Completed; a series is watched over counting, rounded, capped at 100. */
export function progressPercent(entry: WatchEntry, today: string): number {
    if (entry.type === "Movie") return entry.status === COMPLETED ? 100 : 0;
    const counting = countingEpisodes(entry, today);
    if (counting === 0) return 0;
    return Math.min(100, Math.round((watchedEpisodes(entry, today) / counting) * 100));
}

/** Watched time in minutes: a completed series counts all its counting episodes. */
export function watchedMinutes(entry: WatchEntry, today: string): number {
    if (entry.runtime <= 0 || entry.status === "To be released") return 0;
    if (entry.type === "Movie") return entry.status === COMPLETED ? entry.runtime : 0;
    const episodes = entry.status === COMPLETED ? countingEpisodes(entry, today) : watchedEpisodes(entry, today);
    return episodes * entry.runtime;
}

/** Remaining time in minutes, as the detail view shows it: a dropped series still counts. */
export function remainingMinutes(entry: WatchEntry, today: string): number {
    if (entry.runtime <= 0 || entry.status === "To be released") return 0;
    if (entry.type === "Movie") return entry.status === COMPLETED ? 0 : entry.runtime;
    if (!REMAINING_STATUSES.includes(entry.status)) return 0;
    return Math.max(0, countingEpisodes(entry, today) - watchedEpisodes(entry, today)) * entry.runtime;
}

/** Watched episodes of all seasons, released or not; only a rise of it counts as watching. */
const allWatched = (e: WatchEntry): number => sum(e.seasons.map(watchedIn));

/**
 * `after` with `Last Watched` set to `now` when it has more watched episodes than `before` or newly is Completed.
 * A tick taken back, a status away from Completed and every other change keep the stamp as it is.
 */
export function stampWatched(before: WatchEntry, after: WatchEntry, now: Date): WatchEntry {
    const completed = after.status === COMPLETED && before.status !== COMPLETED;
    return completed || allWatched(after) > allWatched(before) ? { ...after, lastWatched: now.toISOString() } : after;
}

/** Only the status changes; Completed clears the priority. No episodes, no finish date. */
export function withStatus(e: WatchEntry, status: WatchStatus): WatchEntry {
    return { ...e, status, priority: status === COMPLETED ? "" : e.priority };
}

/** A status picked by hand, in the detail view or for a selection: `withStatus`, and newly Completed stamps `Last Watched`. */
export function changeStatus(e: WatchEntry, status: WatchStatus, now: Date): WatchEntry {
    return stampWatched(e, withStatus(e, status), now);
}

/** Auto-complete on the last counting episode, reopen when one is taken back; Completed has no priority. */
function applyCompletion(e: WatchEntry, rules: ProgressRules, today: string): WatchEntry {
    const counting = countingEpisodes(e, today);
    const watched = watchedEpisodes(e, today);
    let next = e;
    if (rules.autoCompleteOnLastEpisode && counting > 0 && watched >= counting) {
        const stamp = rules.setFinishDateAutomatically && !e.dateFinished;
        next = { ...e, status: COMPLETED, dateFinished: stamp ? today : e.dateFinished };
    } else if (e.status === COMPLETED && watched < counting) {
        next = { ...e, status: "Watching", dateFinished: "" };
    }
    return next.status === COMPLETED ? { ...next, priority: "" } : next;
}

/** The entry with season `index` replaced by `change(season)`; unchanged when there is no such season. */
function withSeason(
    e: WatchEntry,
    index: number,
    change: (s: Season) => Season,
    rules: ProgressRules,
    today: string,
): WatchEntry {
    const target = e.seasons[index];
    if (!target) return e;
    const seasons = e.seasons.map((s, i) => (i === index ? change(s) : s));
    return applyCompletion({ ...e, seasons }, rules, today);
}

/** Toggles "watched" for one episode of season `season` (0-based index), skipped ones included. */
export function toggleEpisode(e: WatchEntry, season: number, episode: number, rules: ProgressRules, today: string): WatchEntry {
    return withSeason(e, season, (s) => {
        const watched = s.watched.includes(episode) ? s.watched.filter((n) => n !== episode) : sortedUnique([...s.watched, episode]);
        return { ...s, watched };
    }, rules, today);
}

/** Marks every episode of the season watched, skipped ones included. */
export function fillSeason(e: WatchEntry, season: number, rules: ProgressRules, today: string): WatchEntry {
    return withSeason(e, season, fillWatched, rules, today);
}

/** Takes back every episode of the season; numbers beyond its count stay. */
export function clearSeason(e: WatchEntry, season: number, rules: ProgressRules, today: string): WatchEntry {
    return withSeason(e, season, (s) => ({ ...s, watched: s.watched.filter((n) => n < 1 || n > s.episodes) }), rules, today);
}

/** The season with all its episodes watched; numbers beyond its count stay. */
export function fillWatched(s: Season): Season {
    return { ...s, watched: sortedUnique([...s.watched, ...numbersBetween(1, s.episodes)]) };
}

/** A film's one button: Completed with today as finish date, or back to Watching without one. */
export function toggleMovieWatched(e: WatchEntry, today: string): WatchEntry {
    if (e.status === COMPLETED) return { ...e, status: "Watching", dateFinished: "" };
    return { ...e, status: COMPLETED, dateFinished: today, priority: "" };
}
