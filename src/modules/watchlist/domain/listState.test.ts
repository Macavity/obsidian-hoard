import { describe, expect, it } from "vitest";
import { NO_FILTERS } from "./listFilter";
import { defaultStoredState } from "./listState";
import { SHELF_REGISTRY } from "./shelves";

describe("defaultStoredState", () => {
    it("starts with cards, newest added first, no filter, the default rows and no preset", () => {
        const state = defaultStoredState();
        expect(state).toEqual({
            view: "cards",
            filters: NO_FILTERS,
            sort: { key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" },
            layout: SHELF_REGISTRY.ids.map((id) => ({ id, enabled: !SHELF_REGISTRY.defaultOff.includes(id) })),
            preset: null,
        });
    });
    it("hands out fresh objects each time", () => {
        const a = defaultStoredState();
        a.filters.typeExclude.push("Movie");
        expect(defaultStoredState().filters.typeExclude).toEqual([]);
        expect(NO_FILTERS.typeExclude).toEqual([]);
    });
});
