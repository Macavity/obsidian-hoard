import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { hasActiveFilter, NO_FILTERS, sameFilters, visibleEntries } from "./listFilter";

const today = "2026-11-26";
const ids = (list: { id: string }[]) => list.map((e) => e.id);

describe("hasActiveFilter", () => {
    it("is false without filters and true for any flag or exclusion", () => {
        expect(hasActiveFilter(NO_FILTERS)).toBe(false);
        expect(hasActiveFilter({ ...NO_FILTERS, favoritesOnly: true })).toBe(true);
        expect(hasActiveFilter({ ...NO_FILTERS, recentlyArrivedOnly: true })).toBe(true);
        expect(hasActiveFilter({ ...NO_FILTERS, ratingEmptyOnly: true })).toBe(true);
        expect(hasActiveFilter({ ...NO_FILTERS, categoryExclude: [""] })).toBe(true);
        expect(hasActiveFilter({ ...NO_FILTERS, priorityExclude: ["High"] })).toBe(true);
    });
});

describe("sameFilters", () => {
    it("compares flags and exclusions, ignoring the order of an exclusion", () => {
        const a = { ...NO_FILTERS, typeExclude: ["Movie", "Anime"] };
        expect(sameFilters(a, { ...NO_FILTERS, typeExclude: ["Anime", "Movie"] })).toBe(true);
        expect(sameFilters(a, { ...NO_FILTERS, typeExclude: ["Anime"] })).toBe(false);
        expect(sameFilters(a, { ...a, favoritesOnly: true })).toBe(false);
        expect(sameFilters(NO_FILTERS, { ...NO_FILTERS, statusExclude: ["Dropped"] })).toBe(false);
    });
});

describe("visibleEntries platform", () => {
    it("compares platforms without case and outer spaces", () => {
        const e = fakeEntry({ platform: [" Netflix "] });
        expect(visibleEntries([e], { ...NO_FILTERS, platformExclude: ["netflix"] }, null, today)).toEqual([]);
    });
    it("counts a platform exclusion as an active filter", () => {
        expect(hasActiveFilter({ ...NO_FILTERS, platformExclude: [""] })).toBe(true);
        expect(sameFilters(NO_FILTERS, { ...NO_FILTERS, platformExclude: ["x"] })).toBe(false);
    });
});

describe("visibleEntries", () => {
    const entries = [
        fakeEntry({ id: "fav", favorite: true, rating: 4.5 }),
        fakeEntry({ id: "dropped", status: "Dropped", rating: 4 }),
        fakeEntry({ id: "plain", category: ["Noir"] }),
    ];
    it("keeps every entry without filter and search", () => {
        expect(ids(visibleEntries(entries, NO_FILTERS, null, today))).toEqual(["fav", "dropped", "plain"]);
    });
    it("applies the common filters and the search matches together", () => {
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, statusExclude: ["Dropped"] }, null, today))).toEqual(["fav", "plain"]);
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, statusExclude: ["Dropped"] }, new Set(["fav", "dropped"]), today))).toEqual(["fav"]);
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, categoryExclude: ["Noir"] }, null, today))).toEqual(["fav", "dropped"]);
    });
    it("excludes a category whatever its case, like the By category shelf groups it", () => {
        const mixed = [
            fakeEntry({ id: "upper", category: ["Noir"] }),
            fakeEntry({ id: "lower", category: ["noir"] }),
            fakeEntry({ id: "both", category: ["noir", "Drama"] }),
            fakeEntry({ id: "none" }),
        ];
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: ["Noir"] }, null, today))).toEqual(["both", "none"]);
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: ["noir", "drama"] }, null, today))).toEqual(["none"]);
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: [""] }, null, today))).toEqual(["upper", "lower", "both"]);
    });
    it("passes entries without a type or priority through those filters unless the empty value is excluded", () => {
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, typeExclude: ["Movie"], priorityExclude: ["High"] }, null, today))).toEqual(["fav", "dropped", "plain"]);
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, priorityExclude: [""] }, null, today))).toEqual([]);
    });
    it("excludes a half step by its option label, never showing unrated entries", () => {
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, ratingExclude: ["4½★"] }, null, today))).toEqual(["dropped"]);
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, ratingExclude: ["4★"] }, null, today))).toEqual(["fav"]);
    });
});
