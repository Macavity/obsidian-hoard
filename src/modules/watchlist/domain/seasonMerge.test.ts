import { describe, expect, it } from "vitest";
import { season } from "./entryFakes";
import { mergeSourceSeasons } from "./seasonMerge";

describe("mergeSourceSeasons", () => {
    it("adds and raises, never lowers or removes", () => {
        const current = [season({ name: "Season 1", episodes: 10, watched: [1, 2] }), season({ name: "Specials", episodes: 3 })];
        const merged = mergeSourceSeasons(current, [
            { name: "Season 1", episodes: 8, releaseDate: "2020-01-01" },
            { name: "Season 2", episodes: 12, releaseDate: "" },
        ]);
        expect(merged.map((s) => [s.name, s.episodes])).toEqual([["Season 1", 10], ["Specials", 3], ["Season 2", 12]]);
        expect(merged[0]).toMatchObject({ watched: [1, 2], releaseDate: "2020-01-01" });
        expect(merged[2]).toMatchObject({ watched: [], skipped: [], releaseDate: "" });
    });

    it("raises a count, keeps a set date and skipped episodes, matches names loosely", () => {
        const current = [season({ name: "Season 1", episodes: 8, skipped: [3], releaseDate: "2019-05-05" })];
        const merged = mergeSourceSeasons(current, [{ name: " season 1 ", episodes: 12, releaseDate: "2020-01-01" }]);
        expect(merged).toEqual([season({ name: "Season 1", episodes: 12, skipped: [3], releaseDate: "2019-05-05" })]);
    });

    it("does not change the input", () => {
        const current = [season({ name: "Season 1", episodes: 1 })];
        mergeSourceSeasons(current, [{ name: "Season 1", episodes: 5, releaseDate: "" }]);
        expect(current[0]?.episodes).toBe(1);
    });
});
