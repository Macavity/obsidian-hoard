import type { Fm } from "../../../shared/storage/storageTypes";
import { isRecord } from "../../../shared/util/isRecord";
import { PROPS, entryFromProps, entryToProps, readList, readSeason, seasonToProps } from "./entryProps";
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

const LIST_PROPS: ReadonlySet<string> = new Set([PROPS.category, PROPS.director, PROPS.cast, PROPS.studio, PROPS.addedDirector, PROPS.addedCast]);

/**
 * True when the reader dropped or changed an element of a list (a single value counts as one element): a blank
 * or trimmed text, a nested list from an unquoted wikilink, any other non-text. A number read as its text counts as read.
 */
function listPartlyRead(v: unknown): boolean {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    const read = readList(v);
    return read.length !== items.length || read.some((text, i) => text !== (typeof items[i] === "number" ? String(items[i]) : items[i]));
}

/** True when `key` stays as the note has it: unread (see `unread`) or a list read only in part. */
function keeps(raw: Fm, key: string, read: Fm, without: (key: string) => Fm): boolean {
    return unread(raw, key, read, without) || (LIST_PROPS.has(key) && listPartlyRead(raw[key]));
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
        if (!isRecord(item) || !readSeason(item)) return item;
        const season = seasons[next++];
        return season ? { ...item, ...seasonToProps(season) } : item;
    });
}

/**
 * Writes every own property of a note again from what the reader makes of it, in place on `raw`. A value the
 * reader could not read stays as it is (see `keeps`); `Type`, `Progress` and `Total Episodes` are derived; a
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
        } else if (!keeps(raw, key, read, without)) raw[key] = value;
    }
}
