import { describe, expect, it } from "vitest";
import { season } from "./entryFakes";
import { addDeviates, seasonEditDeviates, sourceEpisodeTotal } from "./seasonsLock";

const line = (name: string, episodes: number) => ({ name, episodes, skipped: [], releaseDate: "" });
const src = (number: number, episodes: number) => ({ number, name: `Season ${number}`, episodes, releaseDate: "" });

describe("seasonEditDeviates", () => {
    const two = [season({ name: "Season 1", episodes: 12 }), season({ name: "Season 2", episodes: 12 })];

    it("is false for the same seasons, other case, skipped episodes, more episodes or more seasons", () => {
        expect(seasonEditDeviates(two, [line("season 1 ", 12), { ...line("Season 2", 13), skipped: [3] }])).toBe(false);
        expect(seasonEditDeviates(two, [line("Season 1", 12), line("Season 2", 12), line("Season 3", 1)])).toBe(false);
        expect(seasonEditDeviates([], [line("Season 1", 1)])).toBe(false);
    });

    it("is true when a season is dropped, renamed or loses episodes", () => {
        expect(seasonEditDeviates(two, [line("Season 1", 12)])).toBe(true);
        expect(seasonEditDeviates(two, [line("Season 1", 12), line("Part 2", 12)])).toBe(true);
        expect(seasonEditDeviates(two, [line("Season 1", 10), line("Season 2", 12)])).toBe(true);
    });
});

describe("addDeviates", () => {
    it("is true only when the source has seasons and the episodes field left their total", () => {
        expect(sourceEpisodeTotal([src(1, 12), src(2, 12)])).toBe(24);
        expect(addDeviates([src(1, 12), src(2, 12)], 24)).toBe(false);
        expect(addDeviates([src(1, 12), src(2, 12)], 12)).toBe(true);
        expect(addDeviates([src(1, 12)], 0)).toBe(true);
        expect(addDeviates([], 12)).toBe(false);
    });
});
