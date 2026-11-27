import { changedKeys } from "./changedKeys";
import { isRecord } from "./isRecord";

/** How a list of objects in a note maps to the owner's items. */
export interface ListCodec<T> {
    /** Whether the reader turned this raw element into an item. */
    readable(raw: unknown): boolean;
    /** The fields of an item as the note holds them. */
    toProps(item: T): Record<string, unknown>;
}

/** The note's own object with only the fields that differ between the two items set or removed. */
function patchElement<T>(element: Record<string, unknown>, before: T, after: T, codec: ListCodec<T>): Record<string, unknown> {
    const from = codec.toProps(before);
    const to = codec.toProps(after);
    const out = { ...element };
    for (const key of changedKeys(from, to)) {
        if (key in to) out[key] = to[key];
        else delete out[key];
    }
    return out;
}

/**
 * A list field of a note after an edit from `before` to `after`. Only the fields this edit changed are written onto
 * the note's own objects, so fields the plugin does not know and elements the reader skipped stay as they are;
 * removed items drop their element from the end, added ones are appended. A note whose list does not match `before`
 * (none, or unreadable as a whole) gets the full list of `after`.
 */
export function patchList<T>(raw: unknown, before: readonly T[], after: readonly T[], codec: ListCodec<T>): unknown[] {
    const list: unknown[] | null = Array.isArray(raw) ? raw : null;
    const slots = list ? list.flatMap((item, i) => (codec.readable(item) ? [i] : [])) : [];
    if (!list || slots.length !== before.length) return after.map((item) => codec.toProps(item));
    const out = [...list];
    slots.forEach((slot, i) => {
        const element: unknown = out[slot];
        const from = before[i];
        const to = after[i];
        if (isRecord(element) && from !== undefined && to !== undefined) out[slot] = patchElement(element, from, to, codec);
    });
    const removed = new Set(slots.slice(after.length));
    return [...out.filter((_, i) => !removed.has(i)), ...after.slice(before.length).map((item) => codec.toProps(item))];
}
