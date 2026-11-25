import { describe, expect, it } from "vitest";
import { movie, series } from "../domain/entryFakes";
import { detailStats } from "./detailStats";

const TODAY = "2026-11-24";

describe("detailStats", () => {
    it("shows time left, watched time, episodes and percent of a series (R9)", () => {
        const e = series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50 });
        expect(detailStats(e, TODAY)).toEqual({ timeLeft: 750, timeWatched: 200, watched: 4, total: 19, percent: 21 });
    });

    it("still counts the time left of a dropped series (R9)", () => {
        const e = series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50, status: "Dropped" });
        expect(detailStats(e, TODAY).timeLeft).toBe(750);
    });

    it("counts all episodes as watched time of a series set Completed by hand, the figures stay (R3)", () => {
        const e = series([{ episodes: 12, watched: [1, 2, 3] }], { runtime: 10, status: "Completed" });
        expect(detailStats(e, TODAY)).toEqual({ timeLeft: 0, timeWatched: 120, watched: 3, total: 12, percent: 25 });
    });

    it("shows a completed film as watched, without episodes (R9)", () => {
        expect(detailStats(movie({ runtime: 116, status: "Completed" }), TODAY)).toEqual({ timeLeft: 0, timeWatched: 116, watched: 0, total: 0, percent: 100 });
    });

    it("has no times for an entry to be released, even when its date passed (R8, R9)", () => {
        const e = movie({ runtime: 116, status: "To be released", releaseDate: "2026-11-23" });
        expect(detailStats(e, TODAY)).toMatchObject({ timeLeft: 0, timeWatched: 0 });
    });

    it("has no times without a runtime", () => {
        expect(detailStats(series([{ episodes: 5, watched: [1] }]), TODAY)).toMatchObject({ timeLeft: 0, timeWatched: 0, watched: 1, total: 5 });
    });
});
