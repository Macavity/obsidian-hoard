import { describe, expect, it } from "vitest";
import type { ApiCheckResult } from "../../../shared/api/lookup";
import { comicFromProps } from "./entryProps";
import { comicGaps, hasTotals, type ComicGapField } from "./gaps";

const comic = (part: object = {}) => ({
    ...comicFromProps("Comics/C.md", { Name: "C", URL: "https://myanimelist.net/manga/5/C" }),
    cover: "c.jpg",
    ...part,
});
const checks = (map: Partial<Record<ComicGapField, ApiCheckResult>>) => ({
    lastResult: (_k: string, f: ComicGapField) => map[f],
});
const keys = { comicvine: true };

describe("comicGaps", () => {
    it("finds never-asked missing totals as fillable", () => {
        expect(comicGaps(comic(), checks({}), keys)).toEqual([
            { id: "Comics/C.md", gap: "totals", category: "fillable", reason: { kind: "never" } },
        ]);
    });

    it("retries after a transient failure", () => {
        expect(comicGaps(comic(), checks({ totals: "transient" }), keys)[0]?.reason).toEqual({ kind: "retry" });
    });

    it("asks for the key after nokey", () => {
        expect(comicGaps(comic(), checks({ totals: "nokey" }), keys)[0]?.reason).toEqual({
            kind: "key",
            source: "comicvine",
        });
    });

    it("sends a notfound comic without Comic Vine id to Comic Vine", () => {
        const gaps = comicGaps(comic(), checks({ totals: "notfound" }), keys);
        expect(gaps[0]).toMatchObject({ category: "elsewhere", reason: { kind: "id", source: "comicvine" } });
    });

    it("asks for the key when the id is there but the key is not", () => {
        const e = comic({ comicVineId: 9 });
        const gaps = comicGaps(e, checks({ totals: "notfound" }), { comicvine: false });
        expect(gaps[0]?.reason).toEqual({ kind: "key", source: "comicvine" });
    });

    it("leaves a comic with id and key to the hand", () => {
        const gaps = comicGaps(comic({ comicVineId: 9 }), checks({ totals: "notfound" }), keys);
        expect(gaps[0]?.reason).toEqual({ kind: "manual" });
    });

    it("finds a missing cover through the cover check", () => {
        const gaps = comicGaps(comic({ cover: "", totalChapters: 3 }), checks({ cover: "transient" }), keys);
        expect(gaps).toEqual([{ id: "Comics/C.md", gap: "cover", category: "fillable", reason: { kind: "retry" } }]);
    });

    it("finds no totals gap for a comic with volumes", () => {
        const volumes = [{ name: "1", read: false, releaseDate: "" }];
        expect(comicGaps(comic({ volumes }), checks({}), keys)).toEqual([]);
    });

    it("finds nothing without a source id", () => {
        const bare = { ...comicFromProps("Comics/D.md", { Name: "D" }), cover: "" };
        expect(comicGaps(bare, checks({}), keys)).toEqual([]);
    });
});

describe("hasTotals", () => {
    it("is true for volumes or chapters", () => {
        expect(hasTotals({ volumes: [], totalChapters: 0 })).toBe(false);
        expect(hasTotals({ volumes: [], totalChapters: 1 })).toBe(true);
        expect(hasTotals({ volumes: [{ name: "1", read: false, releaseDate: "" }], totalChapters: 0 })).toBe(true);
    });
});

describe("comicGaps with a lock", () => {
    it("misses no totals the user keeps empty", () => {
        expect(comicGaps(comic({ totalsLocked: true }), checks({}), keys)).toEqual([]);
    });
});
