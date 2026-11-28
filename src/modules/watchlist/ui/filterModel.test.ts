import { describe, expect, it } from "vitest";
import { movie } from "../domain/entryFakes";
import { filterSections } from "./filterModel";

describe("filterModel", () => {
    it("builds the sections from the entries and the priorities", () => {
        const sections = filterSections([movie({ category: ["Noir", "noir"], rating: 2.5 })], { priorities: [{ name: "High", color: "#f00" }] });
        expect(sections.map((s) => [s.id, s.options.map((o) => o.value), s.exclusive?.id])).toEqual([
            ["type", ["Movie", "Series", "Anime"], undefined],
            ["status", ["Watching", "Plan to watch", "Completed", "To be released", "Dropped"], "recentlyArrived"],
            ["rating", ["1★", "2★", "2½★", "3★", "4★", "5★"], "ratingEmpty"],
            ["priority", ["High", ""], undefined],
            ["category", ["Noir", ""], undefined],
            ["platform", [""], undefined],
        ]);
    });
});
