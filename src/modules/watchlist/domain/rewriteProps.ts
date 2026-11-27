import { holds, rewriteOwnKeys } from "../../../shared/storage/rewriteOwn";
import type { Fm } from "../../../shared/storage/storageTypes";
import { isRecord } from "../../../shared/util/isRecord";
import { PROPS, entryFromProps, entryToProps, readList, readSeason, seasonToProps } from "./entryProps";
import type { Season, WatchEntry, WatchType } from "./model";

const LIST_PROPS: ReadonlySet<string> = new Set([PROPS.category, PROPS.director, PROPS.cast, PROPS.studio, PROPS.addedDirector, PROPS.addedCast]);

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
    const keepDerived = seasonsUnread(raw, entry);
    const own = (key: string, value: unknown): boolean => {
        if (key === PROPS.seasons) {
            const list = raw[key];
            if (Array.isArray(list)) raw[key] = rewriteSeasons(list, entry.seasons);
        } else if (key === PROPS.type) raw[key] = value;
        else if (key === PROPS.progress || key === PROPS.totalEpisodes) {
            if (!keepDerived) raw[key] = value;
        } else return false;
        return true;
    };
    rewriteOwnKeys(raw, {
        read: entryToProps(entry, today),
        without: (key) => entryToProps(entryFromProps(id, type, { ...raw, [key]: undefined }), today),
        lists: LIST_PROPS,
        readList,
        own,
    });
}
