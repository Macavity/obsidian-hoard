import { describe, expect, it } from "vitest";
import { movie } from "./entryFakes";
import { hasActiveFilter, NO_FILTERS, ratingOptions, sameFilters, visibleEntries } from "./listFilter";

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

describe("visibleEntries", () => {
    const entries = [
        movie({ id: "fav", favorite: true, rating: 4.5 }),
        movie({ id: "dropped", status: "Dropped", rating: 4 }),
        movie({ id: "plain", category: ["Noir"] }),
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
            movie({ id: "upper", category: ["Noir"] }),
            movie({ id: "lower", category: ["noir"] }),
            movie({ id: "both", category: ["noir", "Drama"] }),
            movie({ id: "none" }),
        ];
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: ["Noir"] }, null, today))).toEqual(["both", "none"]);
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: ["noir", "drama"] }, null, today))).toEqual(["none"]);
        expect(ids(visibleEntries(mixed, { ...NO_FILTERS, categoryExclude: [""] }, null, today))).toEqual(["upper", "lower", "both"]);
    });
    it("excludes a half step by its option label, never showing unrated entries", () => {
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, ratingExclude: ["4½★"] }, null, today))).toEqual(["dropped"]);
        expect(ids(visibleEntries(entries, { ...NO_FILTERS, ratingExclude: ["4★"] }, null, today))).toEqual(["fav"]);
    });
});

describe("ratingOptions", () => {
    it("offers whole stars and only the half steps that are given", () => {
        expect(ratingOptions([movie({ rating: 4.5 }), movie({ rating: 0.5 }), movie({ rating: 3 }), movie({ rating: 2.3 })])).toEqual([
            "½★",
            "1★",
            "2★",
            "3★",
            "4★",
            "4½★",
            "5★",
        ]);
        expect(ratingOptions([])).toEqual(["1★", "2★", "3★", "4★", "5★"]);
    });
    it("labels match what the filter excludes", () => {
        const half = movie({ id: "h", rating: 0.5 });
        expect(visibleEntries([half], { ...NO_FILTERS, ratingExclude: ["½★"] }, null, today)).toEqual([]);
    });
});
