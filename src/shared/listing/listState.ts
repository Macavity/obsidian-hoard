import { NO_FILTERS, type ListFilters } from "./listFilter";
import type { SortChoice } from "./listOrder";
import { normalizeShelfLayout, type ShelfLayoutEntry, type ShelfRegistry } from "./shelfLayout";

/** Everything a list tab shows by; the search and the selection live for the session only. */
export interface ListState {
    view: "cards" | "list";
    query: string;
    filters: ListFilters;
    sort: SortChoice;
    layout: ShelfLayoutEntry[];
    /** The one saved filter, or null. */
    preset: ListFilters | null;
    selecting: boolean;
    selected: ReadonlySet<string>;
    toolbarExpanded: boolean;
}

/** The part of the list state kept on the device. */
export type StoredListState = Pick<ListState, "view" | "filters" | "sort" | "layout" | "preset">;

/** The stored state of a fresh device: cards, the list's default sort, no filter, the default rows, no preset. Fresh objects each call. */
export function defaultStoredState(list: { registry: ShelfRegistry; defaultSort: SortChoice }): StoredListState {
    return {
        view: "cards",
        filters: structuredClone(NO_FILTERS),
        sort: { ...list.defaultSort },
        layout: normalizeShelfLayout(undefined, list.registry),
        preset: null,
    };
}
