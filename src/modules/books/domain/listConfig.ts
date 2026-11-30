import type { ListStateSpec } from "../../../shared/listing/ListStateStore";
import { byCategory, byStatus, commonStrips, type ShelfSpec } from "../../../shared/listing/shelves";
import { BOOK_SORT_KEYS } from "./listSort";
import { BOOK_STATUSES, type BookEntry, type BookStatus } from "./model";

const GROUPINGS: readonly string[] = ["byStatus", "byCategory"];
const TO_BE_RELEASED: BookStatus = "To be released";

/** The books' shelves: Recently read from `Last Read`, By status and By Category exclusive and off by default; no By type. */
export const BOOK_SHELVES: ShelfSpec<BookEntry> = {
    registry: {
        ids: ["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", ...GROUPINGS],
        defaultOff: GROUPINGS,
        exclusive: [GROUPINGS],
    },
    strips: commonStrips<BookEntry>("recentlyRead", (e) => e.lastRead, TO_BE_RELEASED),
    groupings: { byStatus: byStatus(BOOK_STATUSES), byCategory: byCategory() },
};

/** The books tab's state on the device, under its own key: newest added first by default. */
export const BOOK_LIST_STATE: ListStateSpec = {
    storeKey: "booksList",
    registry: BOOK_SHELVES.registry,
    sortKeys: BOOK_SORT_KEYS,
    defaultSort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
};
