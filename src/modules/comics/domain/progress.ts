import { isFuture } from "../../../shared/domain/date";
import type { ComicEntry, ComicStatus, Volume } from "./model";

/** The two settings that drive the completion automation, shared with the watchlist. */
export interface ComicRules {
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
}

/** Volumes as soon as the note has any, chapters otherwise. */
export type TrackingMode = "chapters" | "volumes";

const COMPLETED: ComicStatus = "Completed";
const READING: ComicStatus = "Reading";

export const trackingMode = (e: ComicEntry): TrackingMode => (e.volumes.length > 0 ? "volumes" : "chapters");

const isReleased = (v: Volume, today: string): boolean => !isFuture(v.releaseDate, today);

const released = (e: ComicEntry, today: string): Volume[] => e.volumes.filter((v) => isReleased(v, today));

/** Chapters read, or the read volumes that are released. */
export function readCount(e: ComicEntry, today: string): number {
    return trackingMode(e) === "volumes" ? released(e, today).filter((v) => v.read).length : e.chaptersRead;
}

/** Total chapters, or the released volumes; 0 = unknown. */
export function totalCount(e: ComicEntry, today: string): number {
    return trackingMode(e) === "volumes" ? released(e, today).length : e.totalChapters;
}

/** 0–100: read over total, rounded, capped at 100; 0 for an unknown total. */
export function progressPercent(e: ComicEntry, today: string): number {
    const total = totalCount(e, today);
    if (total === 0) return 0;
    return Math.min(100, Math.round((readCount(e, today) / total) * 100));
}

/** Auto-complete when everything released is read, reopen when progress falls below the total. */
function applyCompletion(e: ComicEntry, rules: ComicRules, today: string): ComicEntry {
    const total = totalCount(e, today);
    const read = readCount(e, today);
    if (rules.autoCompleteOnLastEpisode && total > 0 && read >= total) {
        const stamp = rules.setFinishDateAutomatically && !e.dateFinished;
        return { ...e, status: COMPLETED, dateFinished: stamp ? today : e.dateFinished };
    }
    if (e.status === COMPLETED && read < total) return { ...e, status: READING, dateFinished: "" };
    return e;
}

/** A whole number from 0, and not above `max` when that is above 0. */
function bounded(n: number, max: number): number {
    const low = Math.max(0, Math.floor(n));
    return max > 0 ? Math.min(low, max) : low;
}

/** Chapters read as a form may save them: not above a known total. */
export const boundedRead = (read: number, total: number): number => bounded(read, total);

/** Sets the chapters read, at least 0 and, with a known total, at most the total. */
export function setChaptersRead(e: ComicEntry, n: number, rules: ComicRules, today: string): ComicEntry {
    return applyCompletion({ ...e, chaptersRead: bounded(n, e.totalChapters) }, rules, today);
}

/** Sets the total chapters (0 = unknown); chapters read above a known total are cut down to it. */
export function setTotalChapters(e: ComicEntry, n: number, rules: ComicRules, today: string): ComicEntry {
    const totalChapters = bounded(n, 0);
    return applyCompletion({ ...e, totalChapters, chaptersRead: bounded(e.chaptersRead, totalChapters) }, rules, today);
}

/** Toggles "read" for volume `index` (0-based); unchanged when there is no such volume. */
export function toggleVolume(e: ComicEntry, index: number, rules: ComicRules, today: string): ComicEntry {
    if (!e.volumes[index]) return e;
    const volumes = e.volumes.map((v, i) => (i === index ? { ...v, read: !v.read } : v));
    return applyCompletion({ ...e, volumes }, rules, today);
}

/** Marks every released volume read; a future one cannot have been read. */
export function fillVolumes(e: ComicEntry, rules: ComicRules, today: string): ComicEntry {
    const volumes = e.volumes.map((v) => (isReleased(v, today) ? { ...v, read: true } : v));
    return applyCompletion({ ...e, volumes }, rules, today);
}

/** Takes back every volume. */
export function clearVolumes(e: ComicEntry, rules: ComicRules, today: string): ComicEntry {
    return applyCompletion({ ...e, volumes: e.volumes.map((v) => ({ ...v, read: false })) }, rules, today);
}

const readVolumes = (e: ComicEntry): number => e.volumes.filter((v) => v.read).length;

/** Whether `after` has more read volumes than `before`; by count, so a removed volume never looks like a tick. */
const newlyTicked = (before: ComicEntry, after: ComicEntry): boolean => readVolumes(after) > readVolumes(before);

/**
 * `after` with `Last Read` set to `now` when more chapters are read than in `before`, a volume is newly ticked or
 * it newly is Completed. Taking back and every other change keep the stamp as it is.
 */
export function stampRead(before: ComicEntry, after: ComicEntry, now: Date): ComicEntry {
    const completed = after.status === COMPLETED && before.status !== COMPLETED;
    const rose = after.chaptersRead > before.chaptersRead || newlyTicked(before, after);
    return completed || rose ? { ...after, lastRead: now.toISOString() } : after;
}

/** A status picked by hand, in the detail view or for a selection: progress stays, newly Completed stamps `Last Read`. */
export function changeStatus(e: ComicEntry, status: ComicStatus, now: Date): ComicEntry {
    return stampRead(e, { ...e, status }, now);
}

/** Switches to volumes: `Volume 1…N`, at least one (volume mode is having volumes), none read; the chapter counter stays as it is. */
export function toVolumeMode(e: ComicEntry, count: number): ComicEntry {
    const volumes = Array.from({ length: Math.max(1, bounded(count, 0)) }, (_, i): Volume => ({ name: `Volume ${i + 1}`, read: false, releaseDate: "" }));
    return { ...e, volumes };
}

/** Switches to chapters: the volumes are removed, nothing is converted. */
export function toChapterMode(e: ComicEntry): ComicEntry {
    return { ...e, volumes: [] };
}
