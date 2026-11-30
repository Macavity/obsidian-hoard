import type { ComicEntry, Volume } from "./model";
import type { ComicSourceData } from "./sourceData";

/** The number of a volume named `Volume n` (a trailing number), or its position when the name has none. */
function numberOf(volume: Volume, position: number): number {
    return Number(/(\d+)\s*$/.exec(volume.name)?.[1] ?? position);
}

/** The numbers of the volumes to add, `count` of them: first the ones up to `total` no volume holds, then after the highest. */
function missingNumbers(held: ReadonlySet<number>, total: number, count: number): number[] {
    const out: number[] = [];
    for (let n = 1; n <= total && out.length < count; n++) if (!held.has(n)) out.push(n);
    let last = Math.max(0, ...held);
    while (out.length < count) out.push(++last);
    return out;
}

/**
 * The volumes after the source's count: as many added as the note lacks, a deleted one back in its place first,
 * the rest numbered after the highest; none removed, ticks untouched.
 */
function grownVolumes(volumes: readonly Volume[], total: number): Volume[] {
    const out = volumes.map((v, i) => ({ v, n: numberOf(v, i + 1) }));
    for (const n of missingNumbers(new Set(out.map((x) => x.n)), total, total - volumes.length)) {
        const at = out.findIndex((x) => x.n > n);
        out.splice(at < 0 ? out.length : at, 0, { v: { name: `Volume ${n}`, read: false, releaseDate: "" }, n });
    }
    return out.map((x) => x.v);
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
