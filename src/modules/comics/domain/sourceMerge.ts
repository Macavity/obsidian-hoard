import type { ComicEntry, Volume } from "./model";
import type { ComicSourceData } from "./sourceData";

/** The volumes after the source's count: missing ones added as `Volume n`, none removed, ticks untouched. */
function grownVolumes(volumes: readonly Volume[], total: number): Volume[] {
    const added = Array.from({ length: Math.max(0, total - volumes.length) }, (_, i): Volume => ({ name: `Volume ${volumes.length + i + 1}`, read: false, releaseDate: "" }));
    return [...volumes, ...added];
}

/** The number of a volume named `Volume n` (a trailing number), or its position when the name has none. */
function numberOf(volume: Volume, position: number): number {
    return Number(/(\d+)\s*$/.exec(volume.name)?.[1] ?? position);
}

/** Only the volumes after the last one the note holds: a volume the user removed from the front or middle stays gone. */
function appendedVolumes(volumes: readonly Volume[], total: number): Volume[] {
    const last = volumes.reduce((max, v, i) => Math.max(max, numberOf(v, i + 1)), 0);
    const added = Array.from({ length: Math.max(0, total - last) }, (_, i): Volume => ({ name: `Volume ${last + i + 1}`, read: false, releaseDate: "" }));
    return [...volumes, ...added];
}

/**
 * The note's fields after a source refresh, only ever additive: the cover when the note has none, the chapter total
 * only raised, volumes only in volume mode and only added up to the source's count. Nothing is lowered, emptied or
 * removed, and the read progress stays. With `timed` (the 30-day re-check) it is stricter: the chapter total only
 * when the note has none, volumes only after the last one the note holds.
 */
export function adoptSource(e: ComicEntry, data: ComicSourceData, timed = false): ComicEntry {
    const grow = timed ? appendedVolumes : grownVolumes;
    return {
        ...e,
        cover: e.cover || data.coverUrl,
        totalChapters: timed && e.totalChapters > 0 ? e.totalChapters : Math.max(e.totalChapters, data.totalChapters),
        volumes: e.volumes.length > 0 ? grow(e.volumes, data.totalVolumes) : [],
    };
}
