import { describe, expect, it } from "vitest";
import { movie, series } from "./entryFakes";
import { watchHistoryOf } from "./history";

const counts = (c: Record<string, number[]>) => ({ counts: c, names: [] });

describe("watchHistoryOf", () => {
    it("records ticked episodes per season", () => {
        const before = series([{ watched: [1] }, { watched: [] }]);
        const after = series([{ watched: [1, 2] }, { watched: [1] }]);
        expect(watchHistoryOf(before, after)).toEqual([
            { action: "watched", added: counts({ S1: [2], S2: [1] }), removed: counts({ S1: [], S2: [] }) },
        ]);
    });

    it("records a take-back as removed", () => {
        const before = series([{ watched: [1, 2] }]);
        const after = series([{ watched: [1] }]);
        expect(watchHistoryOf(before, after)).toEqual([
            { action: "watched", added: counts({ S1: [] }), removed: counts({ S1: [2] }) },
        ]);
    });

    it("records no episodes when a series becomes a film: its seasons stay in the note", () => {
        const before = series([{ watched: [1, 2] }]);
        expect(watchHistoryOf(before, { ...before, type: "Movie", seasons: [] })).toEqual([]);
    });

    it("counts a season missing on one side as empty", () => {
        expect(watchHistoryOf(series([]), series([{ watched: [3] }]))).toEqual([
            { action: "watched", added: counts({ S1: [3] }), removed: counts({ S1: [] }) },
        ]);
    });

    it("records status then rating, after progress", () => {
        const before = series([{ watched: [] }], { status: "Plan to watch", rating: 0 });
        const after = series([{ watched: [1] }], { status: "Watching", rating: 8 });
        expect(watchHistoryOf(before, after).map((c) => c.action)).toEqual(["watched", "status", "rating"]);
        expect(watchHistoryOf(before, after)[1]).toEqual({ action: "status", from: "Plan to watch", to: "Watching" });
        expect(watchHistoryOf(before, after)[2]).toEqual({ action: "rating", value: 8 });
    });

    it("a film status change is only a status", () => {
        expect(watchHistoryOf(movie(), movie({ status: "Completed" }))).toEqual([{ action: "status", from: "Plan to watch", to: "Completed" }]);
    });

    it("a name change records nothing", () => {
        expect(watchHistoryOf(movie(), movie({ name: "Heat 2" }))).toEqual([]);
    });
});
