import type { ListStateSpec } from "../../../shared/listing/ListStateStore";
import { SORT_KEYS } from "./listSort";
import { SHELF_REGISTRY } from "./shelves";

/** The watchlist tab's state on the device, under the key it has always had: newest added first by default. */
export const WATCH_LIST_STATE: ListStateSpec = {
    storeKey: "list",
    registry: SHELF_REGISTRY,
    sortKeys: SORT_KEYS,
    defaultSort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
};
