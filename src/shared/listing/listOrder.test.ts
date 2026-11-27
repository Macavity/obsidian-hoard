import { describe, expect, it } from "vitest";
import { compareByOrder, compareTwoLevel, compareUnsetLast, isRecentlyReleased, withTitleTie } from "./listOrder";

describe("compareUnsetLast", () => {
    it("sorts unset (0) after every real value in both directions", () => {
        expect([0, 3, 1].sort((a, b) => compareUnsetLast(a, b, "asc"))).toEqual([1, 3, 0]);
        expect([0, 3, 1].sort((a, b) => compareUnsetLast(a, b, "desc"))).toEqual([3, 1, 0]);
    });
    it("treats two unset values as equal", () => {
        expect(compareUnsetLast(0, 0, "asc")).toBe(0);
    });
});

describe("compareByOrder", () => {
    it("orders by a given list, unknown last", () => {
        expect(["Low", "", "High"].sort((a, b) => compareByOrder(a, b, ["High", "Low"]))).toEqual(["High", "Low", ""]);
    });
});

describe("compareTwoLevel", () => {
    const byLen = (a: string, b: string): number => a.length - b.length;
    const alpha = (a: string, b: string): number => a.localeCompare(b);
    it("falls back to the second comparator on a tie", () => {
        expect(["bb", "a", "ab", "c"].sort(compareTwoLevel(byLen, alpha))).toEqual(["a", "c", "ab", "bb"]);
    });
    it("uses only the first when the second is null", () => {
        expect(compareTwoLevel(byLen, null)("a", "b")).toBe(0);
    });
});

describe("isRecentlyReleased", () => {
    const today = "2026-11-26";
    it("accepts 0 to 7 days back", () => {
        expect(isRecentlyReleased("2026-11-26", today)).toBe(true);
        expect(isRecentlyReleased("2026-11-19", today)).toBe(true);
    });
    it("rejects older, future, empty and malformed dates", () => {
        expect(isRecentlyReleased("2026-11-18", today)).toBe(false);
        expect(isRecentlyReleased("2026-11-27", today)).toBe(false);
        expect(isRecentlyReleased("", today)).toBe(false);
        expect(isRecentlyReleased("2026-11", today)).toBe(false);
    });
});

describe("withTitleTie", () => {
    it("breaks a tie of equal titles by the id", () => {
        const list = [{ id: "Series/Dark", name: "Dark" }, { id: "Movie/Dark", name: "dark" }];
        expect([...list].sort(withTitleTie(() => 0)).map((e) => e.id)).toEqual(["Movie/Dark", "Series/Dark"]);
    });
});
