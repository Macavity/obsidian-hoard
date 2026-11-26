import type { SortChoice } from "../../../design-system/SortPopover";
import { normalizeShelfLayout, type ShelfLayoutEntry } from "../../../shared/listing/shelfLayout";
import { NO_FILTERS, type ListFilters } from "./listFilter";
import { SHELF_REGISTRY } from "./shelves";

/** Everything the list tab shows by; the search and the selection live for the session only. */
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

const copyFilters = (f: ListFilters): ListFilters => structuredClone(f);

/** The stored state of a fresh device: cards, newest added first, no filter, the default rows, no preset. Fresh objects each call. */
export function defaultStoredState(): StoredListState {
    return {
        view: "cards",
        filters: copyFilters(NO_FILTERS),
        sort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
        layout: normalizeShelfLayout(undefined, SHELF_REGISTRY),
        preset: null,
    };
}
