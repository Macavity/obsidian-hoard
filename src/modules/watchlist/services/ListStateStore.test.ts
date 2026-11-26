import { describe, expect, it } from "vitest";
import { LocalStore } from "../../../shared/storage/LocalStore";
import { NO_FILTERS } from "../domain/listFilter";
import { defaultStoredState } from "../domain/listState";
import { ListStateStore } from "./ListStateStore";

/** A LocalStore over an in-memory data file holding `ui`; `saved()` is the ui part that reached the file. */
async function fakeStore(ui?: Record<string, unknown>) {
    let file: unknown = ui && { version: 1, ui };
    const store = new LocalStore({
        loadData: () => Promise.resolve(file),
        saveData: (d) => {
            file = d;
            return Promise.resolve();
        },
    });
    await store.load();
    return Object.assign(store, { saved: () => file });
}

describe("ListStateStore", () => {
    it("loads the defaults when nothing is stored", async () => {
        expect(new ListStateStore(await fakeStore()).load()).toEqual(defaultStoredState());
    });
    it("falls back to the defaults for a broken stored state", async () => {
        expect(new ListStateStore(await fakeStore({ list: { view: 7, sort: "x" } })).load()).toMatchObject({
            view: "cards",
            sort: { key: "dateAdded", dir: "desc" },
        });
        expect(new ListStateStore(await fakeStore({ list: "garbage" })).load()).toEqual(defaultStoredState());
    });
    it("reads each field on its own, keeping what is valid", async () => {
        const store = await fakeStore({
            list: {
                view: "list",
                filters: { favoritesOnly: true, ratingEmptyOnly: "yes", typeExclude: ["Movie", 3], statusExclude: "Dropped" },
                sort: { key: "rating", dir: "sideways", secondKey: "bogus", secondDir: "desc" },
                layout: [{ id: "byStatus", enabled: true }, { id: "nope" }],
                preset: { categoryExclude: ["Noir"] },
            },
        });
        const state = new ListStateStore(store).load();
        expect(state.view).toBe("list");
        expect(state.filters).toEqual({ ...NO_FILTERS, favoritesOnly: true, typeExclude: ["Movie"] });
        expect(state.sort).toEqual({ key: "rating", dir: "desc", secondKey: null, secondDir: "desc" });
        expect(state.layout[0]).toEqual({ id: "byStatus", enabled: true });
        expect(state.layout.find((e) => e.id === "byType")).toEqual({ id: "byType", enabled: false });
        expect(state.preset).toEqual({ ...NO_FILTERS, categoryExclude: ["Noir"] });
    });
    it("keeps a valid second key and its direction", async () => {
        const store = await fakeStore({ list: { sort: { key: "title", dir: "asc", secondKey: "rating", secondDir: "desc" } } });
        expect(new ListStateStore(store).load().sort).toEqual({ key: "title", dir: "asc", secondKey: "rating", secondDir: "desc" });
    });
    it("merges a saved part into what is stored and reads it back", async () => {
        const store = await fakeStore();
        const states = new ListStateStore(store);
        await states.save({ view: "list" });
        await states.save({ preset: { ...NO_FILTERS, favoritesOnly: true } });
        const loaded = new ListStateStore(store).load();
        expect(loaded.view).toBe("list");
        expect(loaded.preset?.favoritesOnly).toBe(true);
        expect(loaded.sort).toEqual(defaultStoredState().sort);
        expect(store.saved()).toMatchObject({ ui: { list: { view: "list" } } });
    });
});
