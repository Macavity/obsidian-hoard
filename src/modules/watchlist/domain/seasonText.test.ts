import { describe, expect, it } from "vitest";
import { season, series } from "./entryFakes";
import { watchedEpisodes } from "./progress";
import { applySeasonEdit, formatSeasonLines, parseSeasonLines } from "./seasonText";

const TODAY = "2026-11-24";

describe("parseSeasonLines", () => {
    it("reads the name and the episode count", () => {
        expect(parseSeasonLines("Season 1: 12")).toStrictEqual([{ name: "Season 1", episodes: 12, skipped: [], releaseDate: "" }]);
    });

    it("reads the skip list and the release date", () => {
        expect(parseSeasonLines("Season 2: 48 (5,8,33-37) [2027-01-15]")).toStrictEqual([
            { name: "Season 2", episodes: 48, skipped: [5, 8, 33, 34, 35, 36, 37], releaseDate: "2027-01-15" },
        ]);
        expect(parseSeasonLines("Season 3: 10 [2027-03-01]")[0]).toMatchObject({ skipped: [], releaseDate: "2027-03-01" });
    });

    it("tolerates spaces around every part", () => {
        expect(parseSeasonLines("  S1 :  4  ( 1 , 3-4 )  [2027-01-15] ")).toStrictEqual([
            { name: "S1", episodes: 4, skipped: [1, 3, 4], releaseDate: "2027-01-15" },
        ]);
    });

    it("keeps a colon inside the name", () => {
        expect(parseSeasonLines("Re: Zero: 25")[0]).toMatchObject({ name: "Re: Zero", episodes: 25 });
        expect(parseSeasonLines("Re:Zero Part 2: 13")[0]).toMatchObject({ name: "Re:Zero Part 2", episodes: 13 });
        expect(parseSeasonLines("2001: 3")[0]).toMatchObject({ name: "2001", episodes: 3 });
    });

    it("ignores lines of another form, one line at a time", () => {
        expect(parseSeasonLines("Re:Zero Part 2: 13\nnur ein Kommentar\n\n: 3\nS1: many\r\nS2: 4")).toStrictEqual([
            { name: "Re:Zero Part 2", episodes: 13, skipped: [], releaseDate: "" },
            { name: "S2", episodes: 4, skipped: [], releaseDate: "" },
        ]);
        expect(parseSeasonLines("")).toEqual([]);
    });

    it("drops only the unreadable entries of a skip list", () => {
        expect(parseSeasonLines("S1: 12 (x,3-y,1-2-3,-5,2)")[0]?.skipped).toEqual([2]);
        expect(parseSeasonLines("S1: 12 (9-5, 1)")[0]?.skipped).toEqual([1]);
    });

    it("keeps skips beyond the count and counts above the limit unchecked", () => {
        expect(parseSeasonLines("S1: 3 (5)")[0]?.skipped).toEqual([5]);
        expect(parseSeasonLines("S1: 20000")[0]?.episodes).toBe(20_000);
    });

    it("ignores a date that is not a full date", () => {
        expect(parseSeasonLines("S1: 3 [2027]")[0]?.releaseDate).toBe("");
    });
});

describe("formatSeasonLines", () => {
    it("writes the skip list and the date only when present", () => {
        expect(formatSeasonLines([
            season({ name: "Season 1", episodes: 12 }),
            season({ name: "Season 2", episodes: 48, skipped: [37, 5, 8, 33, 34, 35, 36, 5] }),
            season({ name: "Season 3", episodes: 10, releaseDate: "2027-03-01" }),
        ])).toBe("Season 1: 12\nSeason 2: 48 (5,8,33-37)\nSeason 3: 10 [2027-03-01]");
        expect(formatSeasonLines([])).toBe("");
    });

    it("is read back by parseSeasonLines", () => {
        const text = formatSeasonLines([season({ name: "Re: Zero", episodes: 25, skipped: [1, 2, 3, 9], releaseDate: "2027-01-15" })]);
        expect(parseSeasonLines(text)).toEqual([{ name: "Re: Zero", episodes: 25, skipped: [1, 2, 3, 9], releaseDate: "2027-01-15" }]);
    });
});

describe("applySeasonEdit", () => {
    it("round-trips skip list and release date", () => {
        const text = "Season 1: 48 (33-37)\nSeason 2: 12 [2027-01-15]";
        expect(formatSeasonLines(applySeasonEdit([], parseSeasonLines(text), false, TODAY))).toBe(text);
    });

    it("keeps a season's MAL ID with its name, and in place when the season was only renamed", () => {
        const prev = [season({ name: "Season 1", episodes: 13, malId: 40496 }), season({ name: "Season 2", episodes: 12, malId: 48417 })];
        const removed = applySeasonEdit(prev, parseSeasonLines("Season 2: 12"), false, TODAY);
        expect(removed.map((s) => s.malId)).toEqual([48417]);
        const swapped = applySeasonEdit(prev, parseSeasonLines("Season 2: 12\nSeason 1: 13"), false, TODAY);
        expect(swapped.map((s) => s.malId)).toEqual([48417, 40496]);
        const renamed = applySeasonEdit(prev, parseSeasonLines("Season 1: 13\nSword Arc: 12"), false, TODAY);
        expect(renamed.map((s) => s.malId)).toEqual([40496, 48417]);
        const added = applySeasonEdit(prev, parseSeasonLines("Season 1: 13\nSeason 2: 12\nSeason 3: 12"), false, TODAY);
        expect(added.map((s) => s.malId)).toEqual([40496, 48417, 0]);
    });

    it("keeps the progress of the season at the same position", () => {
        const prev = [season({ name: "Season 1", episodes: 9, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9] }), season({ name: "Season 2", episodes: 9, watched: [1, 2] })];
        const renamed = applySeasonEdit(prev, parseSeasonLines("Season 1: 9\nPart 2: 9"), false, TODAY);
        expect(renamed[1]).toEqual({ name: "Part 2", episodes: 9, watched: [1, 2], skipped: [], releaseDate: "", malId: 0 });
        const removed = applySeasonEdit(prev, parseSeasonLines("Season 1: 9"), false, TODAY);
        expect(removed).toEqual([prev[0]]);
    });

    it("takes the skip list and the date from the text", () => {
        const prev = [season({ episodes: 4, skipped: [1], releaseDate: "2020-01-01" })];
        expect(applySeasonEdit(prev, parseSeasonLines("Season 1: 4 (2)"), false, TODAY)[0]).toMatchObject({ skipped: [2], releaseDate: "" });
    });

    it("gives a new season no progress unless the entry is completed", () => {
        expect(applySeasonEdit([], parseSeasonLines("S1: 3"), true, TODAY)[0]?.watched).toEqual([1, 2, 3]);
        expect(applySeasonEdit([], parseSeasonLines("S1: 3"), false, TODAY)[0]?.watched).toEqual([]);
    });

    it("keeps a completed entry fully ticked when the count changes", () => {
        const prev = [season({ episodes: 10, watched: range(10) })];
        expect(applySeasonEdit(prev, parseSeasonLines("Season 1: 12"), true, TODAY)[0]?.watched).toEqual(range(12));
    });

    it("leaves the progress when the count does not change", () => {
        const prev = [season({ episodes: 10, watched: [1, 2] })];
        expect(applySeasonEdit(prev, parseSeasonLines("Season 1: 10 (3)"), true, TODAY)[0]?.watched).toEqual([1, 2]);
    });

    it("leaves the progress of an entry that is not completed", () => {
        const prev = [season({ episodes: 10, watched: [1, 2, 3, 4] })];
        expect(applySeasonEdit(prev, parseSeasonLines("Season 1: 12"), false, TODAY)[0]?.watched).toEqual([1, 2, 3, 4]);
    });

    it("leaves the progress when the count drops to 0", () => {
        const prev = [season({ episodes: 10, watched: [1, 2] })];
        expect(applySeasonEdit(prev, parseSeasonLines("Season 1: 0"), true, TODAY)[0]?.watched).toEqual([1, 2]);
        expect(applySeasonEdit(prev, [], true, TODAY)).toEqual([]);
    });

    it("does not tick an unreleased season of a completed entry", () => {
        const prev = [season({ episodes: 2, watched: [1, 2] })];
        const next = applySeasonEdit(prev, parseSeasonLines("S1: 3\nS2: 4 [2027-03-01]"), true, TODAY);
        expect(next.map((s) => s.watched)).toEqual([[1, 2, 3], []]);
    });
});

function range(to: number): number[] {
    return Array.from({ length: to }, (_, k) => k + 1);
}

describe("applySeasonEdit: fewer episodes than watched (edit-form G6)", () => {
    const prev = [season({ name: "Season 1", episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8] })];
    const line = parseSeasonLines("Season 1: 5");
    const eight = [1, 2, 3, 4, 5, 6, 7, 8];

    it("keeps the watched numbers beyond the new count and counts only the real ones", () => {
        const seasons = applySeasonEdit(prev, line, false, TODAY);
        expect(seasons[0]?.watched).toEqual(eight);
        expect(watchedEpisodes({ ...series(), seasons }, TODAY)).toBe(5);
    });

    it("does the same for a completed entry", () => {
        const seasons = applySeasonEdit(prev, line, true, TODAY);
        expect(seasons[0]?.watched).toEqual(eight);
        expect(watchedEpisodes({ ...series(), seasons }, TODAY)).toBe(5);
    });
});

describe("huge numbers in the seasons text", () => {
    it("expands a huge skip range only up to the episode limit", () => {
        const [line] = parseSeasonLines("Season 1: 12 (1-999999999)");
        expect(line?.skipped).toHaveLength(10_000);
    });

    it("fills a completed season with a huge episode count only up to the limit", () => {
        const [s] = applySeasonEdit([season({ episodes: 12 })], parseSeasonLines("Season 1: 999999999"), true, "2026-11-24");
        expect(s?.watched).toHaveLength(10_000);
    });
});
