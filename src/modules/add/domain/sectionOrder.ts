import type { AddKind } from "./provider";

/** The order of the sections in the dialog. */
const ADD_KINDS: readonly AddKind[] = ["anime", "series", "movie"];

/** The kinds of `available` in section order. */
export function orderKinds(available: Iterable<AddKind>): AddKind[] {
    const wanted = new Set(available);
    return ADD_KINDS.filter((kind) => wanted.has(kind));
}
