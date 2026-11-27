import type { Fm } from "./storageTypes";

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A value the note holds: null and an empty list count as none. */
export const holds = (v: unknown): boolean => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);

/** How an owner rewrites the own properties of one note (see `rewriteOwnKeys`). */
export interface OwnRewrite {
    /** What the reader makes of the note, as the encoder writes it. */
    read: Fm;
    /** The same, read from the note without `key`: shows whether the reader made anything of the key's value. */
    without(key: string): Fm;
    /** List properties: one the reader took only in part stays as it is. */
    lists: ReadonlySet<string>;
    /** How the reader reads a list property. */
    readList(v: unknown): string[];
    /** Writes `key` itself (derived values, nested lists); true when it took the key. */
    own?(key: string, value: unknown): boolean;
}

/**
 * True when the note holds a value for `key` the reader made nothing of: reading the note without the key gives
 * the same value for it (`Rating: "oops"` reads as 0 either way). Such a value stays as it is.
 */
function unread(raw: Fm, key: string, spec: OwnRewrite): boolean {
    return holds(raw[key]) && sameJson(spec.without(key)[key], spec.read[key]);
}

/**
 * True when the reader dropped or changed an element of a list (a single value counts as one element): a blank
 * or trimmed text, a nested list from an unquoted wikilink, any other non-text. A number read as its text counts as read.
 */
function listPartlyRead(v: unknown, readList: (v: unknown) => string[]): boolean {
    const items: unknown[] = Array.isArray(v) ? v : [v];
    const read = readList(v);
    return read.length !== items.length || read.some((text, i) => text !== (typeof items[i] === "number" ? String(items[i]) : items[i]));
}

/** True when `key` stays as the note has it: unread (see `unread`) or a list read only in part. */
function keeps(raw: Fm, key: string, spec: OwnRewrite): boolean {
    return unread(raw, key, spec) || (spec.lists.has(key) && listPartlyRead(raw[key], (v) => spec.readList(v)));
}

/**
 * Writes every own property of a note again from what the reader makes of it, in place on `raw`. A value the reader
 * could not read stays as it is; a property the encoder gives only when set is never invented, and none is removed.
 * Foreign properties are not touched; `Date Modified` is written as read, not stamped.
 */
export function rewriteOwnKeys(raw: Fm, spec: OwnRewrite): void {
    for (const [key, value] of Object.entries(spec.read)) {
        if (spec.own?.(key, value)) continue;
        if (!keeps(raw, key, spec)) raw[key] = value;
    }
}
