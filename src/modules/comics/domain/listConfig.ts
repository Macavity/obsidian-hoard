import type { ListStateSpec } from "../../../shared/listing/ListStateStore";
import { byCategory, byStatus, commonStrips, type ShelfSpec } from "../../../shared/listing/shelves";
import { COMIC_SORT_KEYS } from "./listSort";
import { COMIC_STATUSES, type ComicEntry, type ComicStatus } from "./model";

const GROUPINGS: readonly string[] = ["byStatus", "byCategory"];
const TO_BE_RELEASED: ComicStatus = "To be released";

/** The comics' shelves: Recently read from `Last Read`, By status and By Category exclusive and off by default; no By type. */
export const COMIC_SHELVES: ShelfSpec<ComicEntry> = {
    registry: {
        ids: ["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", ...GROUPINGS],
        defaultOff: GROUPINGS,
        exclusive: [GROUPINGS],
    },
    strips: commonStrips<ComicEntry>("recentlyRead", (e) => e.lastRead, TO_BE_RELEASED),
    groupings: { byStatus: byStatus(COMIC_STATUSES), byCategory: byCategory() },
};

/** The comics tab's state on the device, under its own key: newest added first by default. */
export const COMIC_LIST_STATE: ListStateSpec = {
    storeKey: "comicsList",
    registry: COMIC_SHELVES.registry,
    sortKeys: COMIC_SORT_KEYS,
    defaultSort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
};
