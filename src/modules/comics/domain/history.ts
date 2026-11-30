import { counterChange, entryChanges, type HistoryChange, type ProgressDetail } from "../../../shared/domain/history";
import type { ComicEntry } from "./model";
import { trackingMode } from "./progress";

const CHAPTERS = "Ch";

const named = (names: string[]): ProgressDetail => ({ counts: {}, names });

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
    return mode === "volumes" ? volumeChange(before, after) : counterChange(CHAPTERS, before.chaptersRead, after.chaptersRead);
}

/** What an edit changed that the history records: read progress, status, rating. */
export function comicHistoryOf(before: ComicEntry, after: ComicEntry): HistoryChange[] {
    return entryChanges(before, after, readChange(before, after));
}
