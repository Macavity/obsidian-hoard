// The multi-select as plain set operations; every function returns a new set and leaves the given one alone.

import type { SelectState } from "./Shelf";

/** The multi-select as the views see it: a click toggles one title, a shelf header box all of its titles. */
export interface SelectionHooks {
    selecting: boolean;
    selected: ReadonlySet<string>;
    onToggle(id: string): void;
    onToggleMany(ids: readonly string[], on: boolean): void;
}

export function toggleOne(sel: ReadonlySet<string>, id: string): Set<string> {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
}

/** Adds every id of `ids` (`on`) or takes them all out. */
export function toggleMany(sel: ReadonlySet<string>, ids: readonly string[], on: boolean): Set<string> {
    const next = new Set(sel);
    for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
    }
    return next;
}

/** How much of `ids` is selected; an empty group counts as none. */
export function selectStateOf(sel: ReadonlySet<string>, ids: readonly string[]): SelectState {
    const count = ids.filter((id) => sel.has(id)).length;
    if (count === 0) return "none";
    return count === ids.length ? "all" : "some";
}

/** How many selected ids are not among `visible`: titles the search or filter hides. */
export function hiddenSelected(sel: ReadonlySet<string>, visible: readonly string[]): number {
    const shown = new Set(visible);
    return [...sel].filter((id) => !shown.has(id)).length;
}

/** The selection without ids that no longer exist. */
export function pruneSelection(sel: ReadonlySet<string>, existing: ReadonlySet<string>): Set<string> {
    return new Set([...sel].filter((id) => existing.has(id)));
}
