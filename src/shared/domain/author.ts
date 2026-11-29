/** Comparable list of names: trimmed, without duplicates, in sorted order. */
const nameSet = (names: readonly string[]): string => JSON.stringify([...new Set(names.map((n) => n.trim()))].sort());

/**
 * The draft as it is saved: the author stays out of the note while the form still holds the `source`'s (order,
 * duplicates and blanks around names aside), which lives in the device cache or comes with the next fetch; a changed
 * list (an override) is the user's and is kept.
 */
export function authorToSave<D extends { author: string[] }>(draft: D, source: readonly string[]): D {
    if (source.length === 0 || nameSet(draft.author) !== nameSet(source)) return draft;
    return { ...draft, author: [] };
}
