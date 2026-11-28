import { describe, expect, it } from "vitest";
import { NO_CATEGORY, NO_PLATFORM, passesCommonFilters, type CommonFilterable, type CommonFilterCriteria } from "./filterCriteria";

const today = "2026-11-26";
const none: CommonFilterCriteria = {
    favoritesOnly: false,
    recentlyArrivedOnly: false,
    ratingEmptyOnly: false,
    typeExclude: new Set(),
    statusExclude: new Set(),
    ratingExclude: new Set(),
    priorityExclude: new Set(),
    categoryExclude: new Set(),
    platformExclude: new Set(),
};
const item: CommonFilterable = {
    favorite: false,
    type: "Movie",
    status: "Planned",
    rating: 0,
    priority: "",
    releaseDate: "",
    category: [],
    platform: [],
};

describe("passesCommonFilters", () => {
    it("hides an entry only when all its platforms are excluded; none is excludable", () => {
        const c = { ...none, platformExclude: new Set(["netflix"]) };
        expect(passesCommonFilters({ ...item, platform: ["netflix", "print"] }, c, today)).toBe(true);
        expect(passesCommonFilters({ ...item, platform: ["netflix"] }, c, today)).toBe(false);
        expect(passesCommonFilters({ ...item, platform: [] }, { ...none, platformExclude: new Set([NO_PLATFORM]) }, today)).toBe(false);
    });
    it("passes everything without criteria", () => {
        expect(passesCommonFilters(item, none, today)).toBe(true);
    });
    it("filters favorites only", () => {
        const c = { ...none, favoritesOnly: true };
        expect(passesCommonFilters(item, c, today)).toBe(false);
        expect(passesCommonFilters({ ...item, favorite: true }, c, today)).toBe(true);
    });
    it("excludes type, status and priority (empty priority is an option)", () => {
        expect(passesCommonFilters(item, { ...none, typeExclude: new Set(["Movie"]) }, today)).toBe(false);
        expect(passesCommonFilters(item, { ...none, statusExclude: new Set(["Planned"]) }, today)).toBe(false);
        expect(passesCommonFilters(item, { ...none, priorityExclude: new Set([""]) }, today)).toBe(false);
    });
    it("recently arrived replaces the status filter", () => {
        const c = { ...none, recentlyArrivedOnly: true, statusExclude: new Set(["Planned"]) };
        expect(passesCommonFilters({ ...item, releaseDate: "2026-11-24" }, c, today)).toBe(true);
        expect(passesCommonFilters({ ...item, releaseDate: "2026-01-01" }, c, today)).toBe(false);
    });
    it("shows only un-rated entries with ratingEmptyOnly", () => {
        const c = { ...none, ratingEmptyOnly: true };
        expect(passesCommonFilters(item, c, today)).toBe(true);
        expect(passesCommonFilters({ ...item, rating: 4 }, c, today)).toBe(false);
    });
    it("hides un-rated entries once a rating is excluded", () => {
        const c = { ...none, ratingExclude: new Set(["3★"]) };
        expect(passesCommonFilters(item, c, today)).toBe(false);
        expect(passesCommonFilters({ ...item, rating: 3 }, c, today)).toBe(false);
        expect(passesCommonFilters({ ...item, rating: 4 }, c, today)).toBe(true);
    });
    it("passes an entry when one of its categories is not excluded", () => {
        const c = { ...none, categoryExclude: new Set(["Horror"]) };
        expect(passesCommonFilters({ ...item, category: ["Horror", "Classic"] }, c, today)).toBe(true);
        expect(passesCommonFilters({ ...item, category: ["Horror"] }, c, today)).toBe(false);
    });
    it("treats no category as its own option", () => {
        expect(passesCommonFilters({ ...item, category: [] }, { ...none, categoryExclude: new Set([NO_CATEGORY]) }, today)).toBe(false);
        expect(passesCommonFilters({ ...item, category: [] }, { ...none, categoryExclude: new Set(["Horror"]) }, today)).toBe(true);
    });
});
