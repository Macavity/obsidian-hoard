import type { ComicEntry, Volume } from "./model";
import type { ComicSourceData } from "./sourceData";

/** The volumes after the source's count: missing ones added as `Volume n`, none removed, ticks untouched. */
function grownVolumes(volumes: readonly Volume[], total: number): Volume[] {
    const added = Array.from({ length: Math.max(0, total - volumes.length) }, (_, i): Volume => ({ name: `Volume ${volumes.length + i + 1}`, read: false, releaseDate: "" }));
    return [...volumes, ...added];
}

/**
 * The note's fields after a source refresh, only ever additive: the cover when the note has none, the chapter total
 * only raised, volumes only in volume mode and only added up to the source's count. Nothing is lowered, emptied or
 * removed, and the read progress stays.
 */
export function adoptSource(e: ComicEntry, data: ComicSourceData): ComicEntry {
    return {
        ...e,
        cover: e.cover || data.coverUrl,
        totalChapters: Math.max(e.totalChapters, data.totalChapters),
        volumes: e.volumes.length > 0 ? grownVolumes(e.volumes, data.totalVolumes) : [],
    };
}
