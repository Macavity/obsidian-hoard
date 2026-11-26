import type { Fm } from "../../../shared/storage/storageTypes";
import { isRecord } from "../../../shared/util/isRecord";
import { PROPS, entryFromProps, entryToProps, readSeason, seasonToProps } from "./entryProps";
import type { Season, WatchEntry, WatchType } from "./model";

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A value the note holds: null and an empty list count as none. */
const holds = (v: unknown): boolean => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);

/**
 * True when the note holds a value for `key` the reader made nothing of: reading the note without the key gives
 * the same value for it (`Rating: "oops"` reads as 0 either way). Such a value stays as it is.
 */
function unread(raw: Fm, key: string, read: Fm, without: (key: string) => Fm): boolean {
    return holds(raw[key]) && sameJson(without(key)[key], read[key]);
}

/**
 * True when the note holds a season list or `Total Episodes`, but the entry has no seasons: the list could not be
 * read, so `Progress` and `Total Episodes` derived from it would be wrong and stay as they are.
 */
function seasonsUnread(raw: Fm, entry: WatchEntry): boolean {
    return entry.type !== "Movie" && entry.seasons.length === 0 && (holds(raw[PROPS.seasons]) || holds(raw[PROPS.totalEpisodes]));
}

/** Each readable season object gets its season's fields over its own; unknown fields and skipped elements stay. */
function rewriteSeasons(list: readonly unknown[], seasons: readonly Season[]): unknown[] {
    let next = 0;
    return list.map((item) => {
        const season = readSeason(item) && isRecord(item) ? seasons[next++] : undefined;
        return season ? { ...(item as Fm), ...seasonToProps(season) } : item;
    });
}

/**
 * Writes every own property of a note again from what the reader makes of it, in place on `raw`. A value the
 * reader could not read stays as it is (see `unread`); `Type`, `Progress` and `Total Episodes` are derived; a
 * property the encoder gives only when set is never invented, and none is removed. `Seasons` is rewritten only
 * where the note has a list. Foreign properties are not touched; `Date Modified` is written as read, not stamped.
 */
export function rewriteOwnProps(raw: Fm, id: string, type: WatchType, today: string): void {
    const entry = entryFromProps(id, type, raw);
    const read = entryToProps(entry, today);
    const keepDerived = seasonsUnread(raw, entry);
    const without = (key: string): Fm => entryToProps(entryFromProps(id, type, { ...raw, [key]: undefined }), today);
    for (const [key, value] of Object.entries(read)) {
        if (key === PROPS.seasons) {
            const list = raw[key];
            if (Array.isArray(list)) raw[key] = rewriteSeasons(list, entry.seasons);
        } else if (key === PROPS.type) raw[key] = value;
        else if (key === PROPS.progress || key === PROPS.totalEpisodes) {
            if (!keepDerived) raw[key] = value;
        } else if (!unread(raw, key, read, without)) raw[key] = value;
    }
}
