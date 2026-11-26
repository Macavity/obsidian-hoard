import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "../../../shared/listing/listFilter";
import { defaultStoredState } from "../../../shared/listing/listState";
import { WATCH_LIST_STATE } from "./listState";
import { SHELF_REGISTRY } from "./shelves";

describe("defaultStoredState", () => {
    it("starts with cards, newest added first, no filter, the default rows and no preset", () => {
        const state = defaultStoredState(WATCH_LIST_STATE);
        expect(state).toEqual({
            view: "cards",
            filters: NO_FILTERS,
            sort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
            layout: SHELF_REGISTRY.ids.map((id) => ({ id, enabled: !SHELF_REGISTRY.defaultOff.includes(id) })),
            preset: null,
        });
    });
    it("hands out fresh objects each time", () => {
        const a = defaultStoredState(WATCH_LIST_STATE);
        a.filters.typeExclude.push("Movie");
        expect(defaultStoredState(WATCH_LIST_STATE).filters.typeExclude).toEqual([]);
        expect(NO_FILTERS.typeExclude).toEqual([]);
    });
});

describe("WATCH_LIST_STATE", () => {
    it("keeps the watchlist's stored state under its old key", () => {
        expect(WATCH_LIST_STATE.storeKey).toBe("list");
    });
});
