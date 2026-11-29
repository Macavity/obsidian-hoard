import type { ComicEntry, Volume } from "./model";
import type { ComicSourceData } from "./sourceData";

/** The number of a volume named `Volume n` (a trailing number), or its position when the name has none. */
function numberOf(volume: Volume, position: number): number {
    return Number(/(\d+)\s*$/.exec(volume.name)?.[1] ?? position);
}

/**
 * The volumes after the source's count: as many added as the note lacks, numbered after the highest one it holds,
 * none removed, ticks untouched.
 */
function grownVolumes(volumes: readonly Volume[], total: number): Volume[] {
    const last = volumes.reduce((max, v, i) => Math.max(max, numberOf(v, i + 1)), 0);
    const added = Array.from({ length: Math.max(0, total - volumes.length) }, (_, i): Volume => ({ name: `Volume ${last + i + 1}`, read: false, releaseDate: "" }));
    return [...volumes, ...added];
}

/**
 * The note's fields after a source refresh, only ever additive: the cover when the note has none, the chapter total
 * only raised, volumes only in volume mode and only added up to the source's count. Nothing is lowered, emptied or
 * removed, and the read progress stays. With `Totals Locked` the chapter total and the volumes stay as the user keeps
 * them, also when empty.
 */
export function adoptSource(e: ComicEntry, data: ComicSourceData): ComicEntry {
    const cover = e.cover || data.coverUrl;
    if (e.totalsLocked) return { ...e, cover };
    return {
        ...e,
        cover,
        totalChapters: Math.max(e.totalChapters, data.totalChapters),
        volumes: e.volumes.length > 0 ? grownVolumes(e.volumes, data.totalVolumes) : [],
    };
}
