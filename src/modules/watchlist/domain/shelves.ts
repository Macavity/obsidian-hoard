import type { ShelfRegistry } from "../../../shared/listing/shelfLayout";
import { bucketsOf, byCategory, byStatus, commonStrips, type ShelfSpec } from "../../../shared/listing/shelves";
import { WATCH_STATUSES, WATCH_TYPES, type WatchEntry } from "./model";

const GROUPINGS: readonly string[] = ["byType", "byStatus", "byCategory"];

/** The shelves of the card view in default order; the three groupings exclude each other. */
export const SHELF_REGISTRY: ShelfRegistry = {
    ids: ["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", ...GROUPINGS],
    defaultOff: ["byStatus", "byCategory"],
    exclusive: [GROUPINGS],
};

/** The watchlist's shelves: Recently watched from `Last Watched`, and By type next to By status and By Category. */
export const WATCH_SHELVES: ShelfSpec<WatchEntry> = {
    registry: SHELF_REGISTRY,
    strips: commonStrips<WatchEntry>("recentlyWatched", (e) => e.lastWatched, "To be released"),
    groupings: {
        byType: (entries) => bucketsOf(WATCH_TYPES, entries, (e, key) => e.type === key),
        byStatus: byStatus(WATCH_STATUSES),
        byCategory: byCategory(),
    },
};
