import { changedKeys } from "../../../shared/util/changedKeys";
import { isRecord } from "../../../shared/util/isRecord";
import { readSeason, seasonToProps } from "./entryProps";
import type { Season } from "./model";

/** Positions of the raw elements the reader turned into seasons, in order. */
function readableSlots(raw: readonly unknown[]): number[] {
    return raw.flatMap((item, i) => (readSeason(item) === undefined ? [] : [i]));
}

/** The note's own season object with only the fields that differ between the two seasons set or removed. */
function patchElement(element: Record<string, unknown>, before: Season, after: Season): Record<string, unknown> {
    const from = seasonToProps(before);
    const to = seasonToProps(after);
    const out = { ...element };
    for (const key of changedKeys(from, to)) {
        if (key in to) out[key] = to[key];
        else delete out[key];
    }
    return out;
}

/**
 * The `Seasons` value of a note after an edit from `before` to `after`. Only the fields this edit changed are
 * written onto the note's own season objects, so unknown fields, unreadable range texts and elements the reader
 * skipped stay as they are; removed seasons drop their element, added ones are appended. A note whose list does not
 * match `before` (none, implied by `Total Episodes`, or unreadable as a whole) gets the full list of `after`.
 */
export function patchSeasons(raw: unknown, before: readonly Season[], after: readonly Season[]): unknown[] {
    const list: unknown[] | null = Array.isArray(raw) ? raw : null;
    const slots = list ? readableSlots(list) : [];
    if (!list || slots.length !== before.length) return after.map(seasonToProps);
    const out = [...list];
    slots.forEach((slot, i) => {
        const element: unknown = out[slot];
        const from = before[i];
        const to = after[i];
        if (isRecord(element) && from && to) out[slot] = patchElement(element, from, to);
    });
    const removed = new Set(slots.slice(after.length));
    return [...out.filter((_, i) => !removed.has(i)), ...after.slice(before.length).map(seasonToProps)];
}
