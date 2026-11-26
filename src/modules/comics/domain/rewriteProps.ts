import { holds, rewriteOwnKeys } from "../../../shared/storage/rewriteOwn";
import type { Fm } from "../../../shared/storage/storageTypes";
import { isRecord } from "../../../shared/util/isRecord";
import { COMIC_PROPS, comicFromProps, comicToProps, readTexts, readVolume, volumeToProps } from "./entryProps";
import type { Volume } from "./model";

const LIST_PROPS: ReadonlySet<string> = new Set([COMIC_PROPS.category, COMIC_PROPS.author]);
/** Derived for Bases, never read back. */
const DERIVED: ReadonlySet<string> = new Set([COMIC_PROPS.progress, COMIC_PROPS.volumesRead, COMIC_PROPS.totalVolumes]);
/** The chapter counters, which the encoder gives in chapter mode. */
const COUNTERS: ReadonlySet<string> = new Set([COMIC_PROPS.chaptersRead, COMIC_PROPS.totalChapters]);

/** Each readable volume object gets its volume's fields over its own; unknown fields and skipped elements stay. */
function rewriteVolumes(list: readonly unknown[], volumes: readonly Volume[]): unknown[] {
    let next = 0;
    return list.map((item) => {
        if (!isRecord(item) || !readVolume(item)) return item;
        const volume = volumes[next++];
        return volume ? { ...item, ...volumeToProps(volume) } : item;
    });
}

/**
 * Writes every own property of a comic note again from what the reader makes of it, in place on `raw` (see
 * `rewriteOwnKeys`). `Volumes` is rewritten only where the note has a list. When the note holds a `Volumes` value the
 * reader could not read, the comic reads as chapter mode by mistake: the counts derived from the volumes stay as they
 * are, and no chapter counter is added. Foreign properties are not touched; `Date Modified` is written as read.
 */
export function rewriteComicProps(raw: Fm, id: string, today: string): void {
    const entry = comicFromProps(id, raw);
    const volumesUnread = entry.volumes.length === 0 && holds(raw[COMIC_PROPS.volumes]);
    const own = (key: string, value: unknown): boolean => {
        if (key === COMIC_PROPS.volumes) {
            const list = raw[key];
            if (Array.isArray(list)) raw[key] = rewriteVolumes(list, entry.volumes);
        } else if (DERIVED.has(key)) {
            if (!volumesUnread) raw[key] = value;
        } else if (!(volumesUnread && COUNTERS.has(key) && !(key in raw))) return false;
        return true;
    };
    rewriteOwnKeys(raw, {
        read: comicToProps(entry, today),
        without: (key) => comicToProps(comicFromProps(id, { ...raw, [key]: undefined }), today),
        lists: LIST_PROPS,
        readList: readTexts,
        own,
    });
}
