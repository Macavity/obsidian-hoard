import { describe, expect, it } from "vitest";
import { MAX_EPISODE, formatRange, numbersBetween, parseRange } from "./episodeRange";

describe("parseRange", () => {
    it("reads singles and ranges, sorted and without duplicates", () => {
        expect(parseRange("1-4, 7")).toEqual([1, 2, 3, 4, 7]);
        expect(parseRange("7, 1-3, 2")).toEqual([1, 2, 3, 7]);
        expect(parseRange("5-5")).toEqual([5]);
    });

    it("reads an empty text as no episodes", () => {
        expect(parseRange("")).toEqual([]);
        expect(parseRange("  ")).toEqual([]);
    });

    it("ignores whitespace around entries and empty entries between commas", () => {
        expect(parseRange(" 1 ,, 3 - 4 , ")).toEqual([1, 3, 4]);
    });

    it("rejects the whole text when one entry is unreadable", () => {
        expect(parseRange("1-")).toBeUndefined();
        expect(parseRange("x")).toBeUndefined();
        expect(parseRange("1, x")).toBeUndefined();
        expect(parseRange("1-2-3")).toBeUndefined();
        expect(parseRange("5-2")).toBeUndefined();
        expect(parseRange("1 2")).toBeUndefined();
        expect(parseRange("-3")).toBeUndefined();
        expect(parseRange("1.5")).toBeUndefined();
    });

    it("applies the episode limit to every number", () => {
        expect(MAX_EPISODE).toBe(10_000);
        expect(parseRange("10000")).toEqual([10_000]);
        expect(parseRange("10001")).toBeUndefined();
        expect(parseRange("1-10001")).toBeUndefined();
        expect(parseRange("1-99999999")).toBeUndefined();
        expect(parseRange("9999-10000")).toEqual([9_999, 10_000]);
    });
});

describe("formatRange", () => {
    it("collapses runs and joins with comma and space", () => {
        expect(formatRange([1, 2, 3, 7])).toBe("1-3, 7");
        expect(formatRange([1, 3, 7])).toBe("1, 3, 7");
        expect(formatRange([4])).toBe("4");
        expect(formatRange([])).toBe("");
    });

    it("sorts and dedupes first", () => {
        expect(formatRange([7, 2, 1, 2, 3])).toBe("1-3, 7");
    });

    it("round-trips the canonical form", () => {
        for (const text of ["1-4, 7", "1, 3, 7", "1-10", "33-37, 40"]) {
            expect(formatRange(parseRange(text) ?? [])).toBe(text);
        }
    });
});

describe("numbersBetween", () => {
    it("expands a range, and nothing for a backwards one", () => {
        expect(numbersBetween(3, 5)).toEqual([3, 4, 5]);
        expect(numbersBetween(5, 3)).toEqual([]);
    });

    it("stops at MAX_EPISODE, so a huge range cannot freeze the UI", () => {
        const nums = numbersBetween(1, 999_999_999);
        expect(nums).toHaveLength(MAX_EPISODE);
        expect(nums.at(-1)).toBe(MAX_EPISODE);
        expect(numbersBetween(MAX_EPISODE + 1, MAX_EPISODE + 5)).toEqual([]);
    });
});
