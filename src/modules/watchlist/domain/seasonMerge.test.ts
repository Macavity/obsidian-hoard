import { describe, expect, it } from "vitest";
import { season } from "./entryFakes";
import { fillSeasonDates, mergeSourceSeasons } from "./seasonMerge";

describe("mergeSourceSeasons", () => {
    it("adds and raises, never lowers or removes", () => {
        const current = [season({ name: "Season 1", episodes: 10, watched: [1, 2] }), season({ name: "Specials", episodes: 3 })];
        const merged = mergeSourceSeasons(current, [
            { number: 1, name: "Season 1", episodes: 8, releaseDate: "2020-01-01" },
            { number: 2, name: "Season 2", episodes: 12, releaseDate: "" },
        ]);
        expect(merged.map((s) => [s.name, s.episodes])).toEqual([["Season 1", 10], ["Specials", 3], ["Season 2", 12]]);
        expect(merged[0]).toMatchObject({ watched: [1, 2], releaseDate: "2020-01-01" });
        expect(merged[2]).toMatchObject({ watched: [], skipped: [], releaseDate: "" });
    });

    it("raises a count, keeps a set date and skipped episodes, matches names loosely", () => {
        const current = [season({ name: "Season 1", episodes: 8, skipped: [3], releaseDate: "2019-05-05" })];
        const merged = mergeSourceSeasons(current, [{ number: 1, name: " season 1 ", episodes: 12, releaseDate: "2020-01-01" }]);
        expect(merged).toEqual([season({ name: "Season 1", episodes: 12, skipped: [3], releaseDate: "2019-05-05" })]);
    });

    it("does not change the input", () => {
        const current = [season({ name: "Season 1", episodes: 1 })];
        mergeSourceSeasons(current, [{ number: 1, name: "Season 1", episodes: 5, releaseDate: "" }]);
        expect(current[0]?.episodes).toBe(1);
    });

    it("matches a generically named season by number when the source names it differently", () => {
        const current = [season({ name: "Season 1", episodes: 8, watched: [1] }), season({ name: "Season 2", episodes: 9 })];
        const merged = mergeSourceSeasons(current, [
            { number: 1, name: "Stranger Things", episodes: 8, releaseDate: "2016-07-15" },
            { number: 2, name: "Stranger Things 2", episodes: 9, releaseDate: "" },
            { number: 3, name: "Stranger Things 3", episodes: 8, releaseDate: "" },
        ]);
        expect(merged.map((s) => s.name)).toEqual(["Season 1", "Season 2", "Stranger Things 3"]);
        expect(merged[0]).toMatchObject({ watched: [1], releaseDate: "2016-07-15" });
    });

    it("prefers a name match and gives each season of the note to one source season only", () => {
        const current = [season({ name: "Specials", episodes: 2 }), season({ name: "Staffel 1", episodes: 4 })];
        const merged = mergeSourceSeasons(current, [
            { number: 1, name: "Season 1", episodes: 6, releaseDate: "" },
            { number: 1, name: "Specials", episodes: 3, releaseDate: "" },
        ]);
        expect(merged.map((s) => [s.name, s.episodes])).toEqual([["Specials", 3], ["Staffel 1", 6]]);
    });

    it("matches by MAL ID first, so a gap in the note does not move the ticks", () => {
        const current = [
            season({ name: "Season 1", episodes: 13, malId: 40496 }),
            season({ name: "Season 2", episodes: 12, malId: 48418, watched: [1, 2, 3] }),
        ];
        const merged = mergeSourceSeasons(current, [
            { number: 1, name: "Season 1", episodes: 13, releaseDate: "", malId: 40496 },
            { number: 2, name: "Season 2", episodes: 12, releaseDate: "2023-01-08", malId: 48417 },
            { number: 3, name: "Season 3", episodes: 12, releaseDate: "", malId: 48418 },
        ]);
        expect(merged.map((s) => [s.name, s.malId, s.watched])).toEqual([
            ["Season 1", 40496, []],
            ["Season 2", 48418, [1, 2, 3]],
            ["Season 2", 48417, []],
        ]);
    });

    it("fills a missing MAL ID of a matched season and keeps its progress", () => {
        const current = [season({ name: "Season 1", episodes: 13, watched: [1] })];
        const merged = mergeSourceSeasons(current, [{ number: 1, name: "Season 1", episodes: 13, releaseDate: "", malId: 40496 }]);
        expect(merged).toEqual([season({ name: "Season 1", episodes: 13, watched: [1], malId: 40496 })]);
    });
});

describe("fillSeasonDates", () => {
    it("fills only empty dates and MAL IDs of matched seasons", () => {
        const current = [season({ name: "Season 1", episodes: 24, watched: [1] }), season({ name: "Season 3", episodes: 5, releaseDate: "2030-01-01" })];
        const filled = fillSeasonDates(current, [
            { number: 1, name: "Season 1", episodes: 12, releaseDate: "2020-01-01", malId: 5 },
            { number: 2, name: "Season 2", episodes: 12, releaseDate: "2021-01-01", malId: 6 },
            { number: 3, name: "Season 3", episodes: 12, releaseDate: "2022-01-01", malId: 7 },
        ]);
        expect(filled).toEqual([
            season({ name: "Season 1", episodes: 24, watched: [1], releaseDate: "2020-01-01", malId: 5 }),
            season({ name: "Season 3", episodes: 5, releaseDate: "2030-01-01", malId: 7 }),
        ]);
    });

    it("leaves an empty list empty", () => {
        expect(fillSeasonDates([], [{ number: 1, name: "Season 1", episodes: 12, releaseDate: "", malId: 0 }])).toEqual([]);
    });
});
