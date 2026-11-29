import { MAX_EPISODE, numbersBetween } from "../../../shared/domain/episodeRange";
import type { HistoryChange, ProgressDetail } from "../../../shared/domain/history";
import type { ComicEntry } from "./model";
import { trackingMode } from "./progress";

const CHAPTERS = "Ch";

const chapters = (nums: number[]): ProgressDetail => ({ counts: nums.length > 0 ? { [CHAPTERS]: nums } : {}, names: [] });
const named = (names: string[]): ProgressDetail => ({ counts: {}, names });

/** The chapters between the counters, cut at the maximum: `added` on a rise, `removed` on a fall. */
function chapterChange(before: ComicEntry, after: ComicEntry): HistoryChange | undefined {
    const rose = numbersBetween(before.chaptersRead + 1, Math.min(after.chaptersRead, MAX_EPISODE));
    const fell = numbersBetween(after.chaptersRead + 1, Math.min(before.chaptersRead, MAX_EPISODE));
    if (rose.length === 0 && fell.length === 0) return undefined;
    return { action: "read", added: chapters(rose), removed: chapters(fell) };
}

/** Volumes newly read and newly not read, compared by name. */
function volumeChange(before: ComicEntry, after: ComicEntry): HistoryChange | undefined {
    const wasRead = new Map(before.volumes.map((v) => [v.name, v.read]));
    const added = after.volumes.filter((v) => v.read && wasRead.get(v.name) !== true).map((v) => v.name);
    const removed = after.volumes.filter((v) => !v.read && wasRead.get(v.name) === true).map((v) => v.name);
    if (added.length === 0 && removed.length === 0) return undefined;
    return { action: "read", added: named(added), removed: named(removed) };
}

function readChange(before: ComicEntry, after: ComicEntry): HistoryChange | undefined {
    const mode = trackingMode(after);
    if (mode !== trackingMode(before)) return undefined;
    return mode === "volumes" ? volumeChange(before, after) : chapterChange(before, after);
}

/** What an edit changed that the history records: read progress, status, rating. */
export function comicHistoryOf(before: ComicEntry, after: ComicEntry): HistoryChange[] {
    const changes: HistoryChange[] = [];
    const read = readChange(before, after);
    if (read) changes.push(read);
    if (before.status !== after.status) changes.push({ action: "status", from: before.status, to: after.status });
    if (before.rating !== after.rating) changes.push({ action: "rating", value: after.rating });
    return changes;
}
