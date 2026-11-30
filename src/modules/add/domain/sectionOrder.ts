import type { AddKind } from "./provider";

/** The order of the sections in the dialog. */
const ADD_KINDS: readonly AddKind[] = ["anime", "series", "movie", "comic", "book"];

/** The kinds of `available` in section order; `first`, when offered, goes on top. */
export function orderKinds(available: Iterable<AddKind>, first?: AddKind): AddKind[] {
    const wanted = new Set(available);
    const ordered = ADD_KINDS.filter((kind) => wanted.has(kind));
    return first && wanted.has(first) ? [first, ...ordered.filter((kind) => kind !== first)] : ordered;
}
