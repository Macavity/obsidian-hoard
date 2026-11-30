import { percentOf } from "../../../shared/domain/progress";
import { describe, expect, it } from "vitest";
import { movie, series } from "./entryFakes";
import {
    changeStatus,
    clearSeason,
    countingEpisodes,
    fillSeason,
    watchProgress,
    remainingMinutes,
    stampWatched,
    toggleEpisode,
    toggleMovieWatched,
    totalEpisodes,
    watchedEpisodes,
    watchedMinutes,
    withStatus,
} from "./progress";

const TODAY = "2026-11-24";
const rules = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: true };

describe("a later season after Completed", () => {
    const all = range(1, 10);

    it("lowers the percent but never re-evaluates the status on read (progress G5)", () => {
        const done = series([{ episodes: 10, watched: all }, { episodes: 10, releaseDate: "2026-12-01" }], { status: "Completed", dateFinished: "2026-11-01" });
        expect(percentOf(watchProgress(done, TODAY))).toBe(100);
        expect(percentOf(watchProgress(done, "2026-12-02"))).toBeLessThan(100);
        expect(done.status).toBe("Completed");
        expect(done.dateFinished).toBe("2026-11-01");
    });

    it("reopens to Watching with an empty end date on the next episode change (progress G5)", () => {
        const done = series([{ episodes: 10, watched: all }, { episodes: 10, releaseDate: "2026-12-01" }], { status: "Completed", dateFinished: "2026-11-01" });
        const later = "2026-12-02";
        const off = toggleEpisode(done, 0, 10, rules, later);
        expect(off.status).toBe("Watching");
        expect(off.dateFinished).toBe("");
        const on = toggleEpisode(off, 0, 10, rules, later);
        expect(on.status).toBe("Watching");
        expect(on.dateFinished).toBe("");
    });

    it("has no counting episodes when all are skipped and does not auto-complete (progress G3)", () => {
        const e = series([{ episodes: 3, skipped: [1, 2, 3] }], { status: "Watching" });
        expect(countingEpisodes(e, TODAY)).toBe(0);
        const watched = toggleEpisode(e, 0, 1, rules, TODAY);
        expect(watched.status).toBe("Watching");
        expect(fillSeason(e, 0, rules, TODAY).status).toBe("Watching");
    });
});

describe("counting", () => {
    it("ignores unreleased seasons and skipped episodes in the total", () => {
        const e = series([{ episodes: 10, skipped: [9] }, { episodes: 8, releaseDate: "2099-01-01" }]);
        expect(countingEpisodes(e, TODAY)).toBe(9);
    });

    it("counts two released seasons with skips", () => {
        const e = series([{ episodes: 9, watched: [1, 2, 3] }, { episodes: 10, skipped: [4, 7] }]);
        expect(totalEpisodes(e, TODAY)).toBe(19);
        expect(countingEpisodes(e, TODAY)).toBe(17);
        expect(watchedEpisodes(e, TODAY)).toBe(3);
    });

    it("lets a season count once its release date has passed", () => {
        const e = series([{ episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { episodes: 10, releaseDate: "2027-03-01" }]);
        expect(countingEpisodes(e, TODAY)).toBe(10);
        expect(percentOf(watchProgress(e, TODAY))).toBe(100);
        expect(countingEpisodes(e, "2027-03-02")).toBe(20);
        expect(percentOf(watchProgress(e, "2027-03-02"))).toBe(50);
        expect(totalEpisodes(e, TODAY)).toBe(10);
        expect(totalEpisodes(e, "2027-03-02")).toBe(20);
    });

    it("counts a season released today", () => {
        expect(countingEpisodes(series([{ episodes: 4, releaseDate: TODAY }]), TODAY)).toBe(4);
    });

    it("counts only watched numbers inside the season", () => {
        expect(watchedEpisodes(series([{ episodes: 9, watched: [1, 2, 3, 12] }]), TODAY)).toBe(3);
    });

    it("never lets skips drive a season below zero", () => {
        expect(countingEpisodes(series([{ episodes: 2, skipped: [1, 2, 3] }]), TODAY)).toBe(0);
    });

    it("gives a movie no episodes", () => {
        expect(totalEpisodes(movie(), TODAY)).toBe(0);
        expect(countingEpisodes(movie(), TODAY)).toBe(0);
    });
});

describe("watchProgress", () => {
    it("is watched over counting episodes, skips out of the total", () => {
        expect(watchProgress(series([{ episodes: 19, watched: [1, 2, 3, 4] }]), TODAY)).toEqual({ read: 4, total: 19 });
        expect(watchProgress(series([{ episodes: 48, skipped: [33, 34, 35, 36, 37], watched: range(1, 48).filter((n) => n < 33 || n > 37) }]), TODAY)).toEqual({ read: 43, total: 43 });
        expect(watchProgress(series([{ episodes: 4, skipped: [4], watched: [1, 2, 3, 4] }]), TODAY)).toEqual({ read: 4, total: 3 });
    });

    it("is 0 of 0 without counting episodes", () => {
        expect(watchProgress(series(), TODAY)).toEqual({ read: 0, total: 0 });
    });

    it("is 1 of 1 for a completed movie and 0 of 1 otherwise", () => {
        expect(watchProgress(movie({ status: "Completed" }), TODAY)).toEqual({ read: 1, total: 1 });
        expect(watchProgress(movie({ status: "Watching" }), TODAY)).toEqual({ read: 0, total: 1 });
    });
});

describe("toggleEpisode", () => {
    it("toggles one episode, also with gaps", () => {
        const a = toggleEpisode(series([{ episodes: 10, watched: [1, 2, 3] }]), 0, 7, rules, TODAY);
        expect(a.seasons[0]?.watched).toEqual([1, 2, 3, 7]);
        const b = toggleEpisode(a, 0, 2, rules, TODAY);
        expect(b.seasons[0]?.watched).toEqual([1, 3, 7]);
    });

    it("leaves the other seasons and the input untouched", () => {
        const e = series([{ episodes: 3, watched: [1] }, { episodes: 3, watched: [2] }]);
        const next = toggleEpisode(e, 1, 3, rules, TODAY);
        expect(next.seasons[0]).toBe(e.seasons[0]);
        expect(next.seasons[1]?.watched).toEqual([2, 3]);
        expect(e.seasons[1]?.watched).toEqual([2]);
    });

    it("returns the entry unchanged for an unknown season", () => {
        const e = series([{ episodes: 3 }]);
        expect(toggleEpisode(e, 4, 1, rules, TODAY)).toBe(e);
    });

    it("completes on the last episode and stamps the finish date", () => {
        const e = toggleEpisode(series([{ episodes: 2, watched: [1] }]), 0, 2, rules, TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
    });

    it("clears the priority when it completes", () => {
        const e = toggleEpisode(series([{ episodes: 2, watched: [1] }], { priority: "High" }), 0, 2, rules, TODAY);
        expect(e.priority).toBe("");
    });

    it("does not stamp the finish date when that rule is off", () => {
        const e = toggleEpisode(series([{ episodes: 2, watched: [1] }]), 0, 2, { ...rules, setFinishDateAutomatically: false }, TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: "" });
    });

    it("does not complete when auto-complete is off", () => {
        const e = toggleEpisode(series([{ episodes: 2, watched: [1] }]), 0, 2, { ...rules, autoCompleteOnLastEpisode: false }, TODAY);
        expect(e.status).toBe("Watching");
    });

    it("keeps an existing finish date", () => {
        const e = toggleEpisode(series([{ episodes: 2, watched: [1] }], { dateFinished: "2026-01-05" }), 0, 2, rules, TODAY);
        expect(e.dateFinished).toBe("2026-01-05");
    });

    it("completes once the counting episodes are watched, skipped ones aside", () => {
        const e = toggleEpisode(series([{ episodes: 3, skipped: [3], watched: [1] }]), 0, 2, rules, TODAY);
        expect(e.status).toBe("Completed");
    });

    it("reopens a completed entry when an episode is taken back", () => {
        const done = series([{ episodes: 2, watched: [1, 2] }], { status: "Completed", dateFinished: "2026-01-01" });
        const e = toggleEpisode(done, 0, 2, rules, TODAY);
        expect(e).toMatchObject({ status: "Watching", dateFinished: "" });
        expect(e.seasons[0]?.watched).toEqual([1]);
    });

    it("reopens a hand-completed entry on any click while not all are watched", () => {
        const e = withStatus(series([{ episodes: 12, watched: [1, 2, 3] }]), "Completed");
        expect(toggleEpisode(e, 0, 4, rules, TODAY).status).toBe("Watching");
        expect(toggleEpisode(e, 0, 4, { autoCompleteOnLastEpisode: false, setFinishDateAutomatically: false }, TODAY).status).toBe("Watching");
    });

    it("leaves status and priority of an already completed entry and fills a missing finish date", () => {
        const done = series([{ episodes: 2, watched: [1, 2] }], { status: "Completed" });
        const e = toggleEpisode(done, 0, 5, rules, TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
    });

    it("never auto-completes without counting episodes", () => {
        const e = toggleEpisode(series([{ episodes: 1, skipped: [1] }]), 0, 1, rules, TODAY);
        expect(e.status).toBe("Watching");
    });

    it("ignores unreleased seasons for completion", () => {
        const e = toggleEpisode(series([{ episodes: 1 }, { episodes: 5, releaseDate: "2099-01-01" }]), 0, 1, rules, TODAY);
        expect(e.status).toBe("Completed");
    });
});

describe("fillSeason and clearSeason", () => {
    it("marks every episode of the season, skipped ones included", () => {
        const e = fillSeason(series([{ episodes: 3, watched: [1] }, { episodes: 4, watched: [2], skipped: [3] }]), 1, rules, TODAY);
        expect(e.seasons[1]?.watched).toEqual([1, 2, 3, 4]);
        expect(e.status).toBe("Watching");
    });

    it("completes the entry when the last season is filled", () => {
        const e = fillSeason(series([{ episodes: 2 }], { priority: "High" }), 0, rules, TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
    });

    it("clears only the given season and reopens a completed entry", () => {
        const done = series([{ episodes: 2, watched: [1, 2] }, { episodes: 2, watched: [1, 2] }], { status: "Completed", dateFinished: TODAY });
        const e = clearSeason(done, 1, rules, TODAY);
        expect(e.seasons.map((s) => s.watched)).toEqual([[1, 2], []]);
        expect(e).toMatchObject({ status: "Watching", dateFinished: "" });
    });

    it("keeps watched numbers beyond the season count", () => {
        expect(fillSeason(series([{ episodes: 2, watched: [9] }]), 0, rules, TODAY).seasons[0]?.watched).toEqual([1, 2, 9]);
        expect(clearSeason(series([{ episodes: 2, watched: [1, 9] }]), 0, rules, TODAY).seasons[0]?.watched).toEqual([9]);
    });

    it("returns the entry unchanged for an unknown season", () => {
        const e = series([{ episodes: 2 }]);
        expect(fillSeason(e, 3, rules, TODAY)).toBe(e);
        expect(clearSeason(e, -1, rules, TODAY)).toBe(e);
    });
});

describe("toggleMovieWatched", () => {
    it("completes with today as finish date, whatever the rules", () => {
        const e = toggleMovieWatched(movie({ status: "Plan to watch", priority: "High", dateFinished: "2020-01-01" }), TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
    });

    it("reopens a completed movie and clears the finish date", () => {
        const e = toggleMovieWatched(movie({ status: "Completed", dateFinished: TODAY }), TODAY);
        expect(e).toMatchObject({ status: "Watching", dateFinished: "" });
    });
});

describe("withStatus", () => {
    it("does not touch episodes when the status is set by hand", () => {
        const e = withStatus(series([{ episodes: 12, watched: [1, 2, 3] }]), "Completed");
        expect(e.seasons[0]?.watched).toEqual([1, 2, 3]);
        expect(e.dateFinished).toBe("");
    });

    it("clears the priority only for Completed", () => {
        expect(withStatus(movie({ priority: "High" }), "Completed").priority).toBe("");
        expect(withStatus(movie({ priority: "High" }), "Dropped")).toMatchObject({ status: "Dropped", priority: "High" });
    });

    it("keeps the release date", () => {
        expect(withStatus(movie({ status: "To be released", releaseDate: "2026-11-23" }), "Watching").releaseDate).toBe("2026-11-23");
    });
});

describe("changeStatus", () => {
    const now = new Date("2026-11-24T10:00:00.000Z");
    it("stamps Last Watched when the entry newly becomes Completed, and only then", () => {
        expect(changeStatus(movie({ priority: "High" }), "Completed", now)).toMatchObject({ status: "Completed", priority: "", lastWatched: now.toISOString() });
        expect(changeStatus(movie({ status: "Completed", lastWatched: "x" }), "Completed", now).lastWatched).toBe("x");
        expect(changeStatus(movie({ lastWatched: "x" }), "Dropped", now)).toMatchObject({ status: "Dropped", lastWatched: "x" });
    });
});

describe("watchedMinutes and remainingMinutes", () => {
    const show = series([{ episodes: 19, watched: [1, 2, 3, 4] }], { runtime: 50 });

    it("counts watched and remaining time of a series", () => {
        expect(remainingMinutes(show, TODAY)).toBe(750);
        expect(watchedMinutes(show, TODAY)).toBe(200);
    });

    it("keeps counting the remaining time of a dropped series", () => {
        expect(remainingMinutes({ ...show, status: "Dropped" }, TODAY)).toBe(750);
        expect(remainingMinutes({ ...show, status: "Plan to watch" }, TODAY)).toBe(750);
    });

    it("counts a completed series as fully watched with nothing left", () => {
        const done = { ...show, status: "Completed" };
        expect(watchedMinutes(done, TODAY)).toBe(950);
        expect(remainingMinutes(done, TODAY)).toBe(0);
    });

    it("counts nothing left for a status outside the remaining set", () => {
        expect(remainingMinutes({ ...show, status: "watching" }, TODAY)).toBe(0);
    });

    it("counts a movie by its status", () => {
        expect(watchedMinutes(movie({ runtime: 116, status: "Completed" }), TODAY)).toBe(116);
        expect(remainingMinutes(movie({ runtime: 116, status: "Completed" }), TODAY)).toBe(0);
        expect(watchedMinutes(movie({ runtime: 116 }), TODAY)).toBe(0);
        expect(remainingMinutes(movie({ runtime: 116, status: "Dropped" }), TODAY)).toBe(116);
    });

    it("is 0 for To be released and for no runtime", () => {
        expect(watchedMinutes({ ...show, status: "To be released" }, TODAY)).toBe(0);
        expect(remainingMinutes({ ...show, status: "To be released" }, TODAY)).toBe(0);
        expect(watchedMinutes({ ...show, runtime: 0 }, TODAY)).toBe(0);
        expect(remainingMinutes(movie({ runtime: 0 }), TODAY)).toBe(0);
    });
});

describe("stampWatched", () => {
    const now = new Date("2026-03-01T12:00:00.000Z");

    it("stamps last watched only when an episode was added or the entry completed", () => {
        const before = series([{ episodes: 10, watched: [1] }]);
        expect(stampWatched(before, series([{ episodes: 10, watched: [1, 2] }]), now).lastWatched).toBe(now.toISOString());
        expect(stampWatched(before, series([{ episodes: 10, watched: [] }]), now).lastWatched).toBe("");
        expect(stampWatched(before, { ...before, status: "Completed" }, now).lastWatched).toBe(now.toISOString());
        expect(stampWatched(before, { ...before, rating: 4 }, now).lastWatched).toBe("");
    });

    it("keeps the stamp of an entry that stays Completed and of a film taken back", () => {
        const done = movie({ status: "Completed", lastWatched: "2026-01-01T00:00:00.000Z" });
        expect(stampWatched(done, { ...done, rating: 5 }, now).lastWatched).toBe("2026-01-01T00:00:00.000Z");
        expect(stampWatched(done, toggleMovieWatched(done, "2026-03-01"), now).lastWatched).toBe("2026-01-01T00:00:00.000Z");
    });

    it("stamps a film marked as watched", () => {
        const m = movie();
        expect(stampWatched(m, toggleMovieWatched(m, "2026-03-01"), now).lastWatched).toBe(now.toISOString());
    });
});

function range(from: number, to: number): number[] {
    return Array.from({ length: to - from + 1 }, (_, k) => from + k);
}
