import type { ComicEntry, Volume } from "./model";

/** A new unread volume named `Volume n`, n one above the count; the first one switches the entry to volumes. */
export function addVolume(e: ComicEntry): ComicEntry {
    return { ...e, volumes: [...e.volumes, { name: `Volume ${e.volumes.length + 1}`, read: false, releaseDate: "" }] };
}

/** Without volume `index` (0-based); the last one removed switches the entry back to chapters. Unchanged for none. */
export function removeVolume(e: ComicEntry, index: number): ComicEntry {
    return e.volumes[index] ? { ...e, volumes: e.volumes.filter((_, i) => i !== index) } : e;
}

/** Changes volume `index` (0-based) by `part`; unchanged when there is no such volume. */
export function editVolume(e: ComicEntry, index: number, part: Partial<Pick<Volume, "name" | "releaseDate">>): ComicEntry {
    return e.volumes[index] ? { ...e, volumes: e.volumes.map((v, i) => (i === index ? { ...v, ...part } : v)) } : e;
}
