import { describe, expect, it } from "vitest";
import type { ApiCheckResult } from "../../../shared/api/lookup";
import type { GapReason } from "../../../shared/domain/gaps";
import { entryFromProps } from "./entryProps";
import { undatedSeasons, watchGaps, type WatchGapField } from "./gaps";
import type { Season } from "./model";

const season = (name: string, releaseDate: string): Season => ({
    name,
    episodes: 10,
    watched: [],
    skipped: [],
    releaseDate,
    malId: 0,
});
const series = (part: object = {}) => ({ ...entryFromProps("Series/X.md", "Series", { Name: "X" }), imdbId: "tt1", ...part });
const checks = (map: Partial<Record<WatchGapField, ApiCheckResult>>) => ({
    lastResult: (_k: string, f: WatchGapField) => map[f],
});
const only = (reason: GapReason, gap = "totals") => [
    {
        id: "Series/X.md",
        gap,
        category: reason.kind === "never" || reason.kind === "retry" ? "fillable" : "elsewhere",
        reason,
    },
];

describe("watchGaps", () => {
    it("finds a never-asked missing season list as fillable", () => {
        expect(watchGaps(series({ cover: "c.jpg" }), checks({}), { tmdb: true })).toEqual(only({ kind: "never" }));
    });

    it.each<[ApiCheckResult, GapReason]>([
        ["ok", { kind: "never" }],
        ["transient", { kind: "retry" }],
        ["nokey", { kind: "key", source: "tmdb" }],
    ])("maps a %s check", (result, reason) => {
        const gaps = watchGaps(series({ cover: "c.jpg" }), checks({ seasons: result }), { tmdb: true });
        expect(gaps).toEqual(only(reason));
    });

    it("sends a series the sources answered without seasons to TMDB when it lacks the id", () => {
        const gaps = watchGaps(series({ cover: "c.jpg" }), checks({ seasons: "notfound" }), { tmdb: true });
        expect(gaps).toEqual(only({ kind: "id", source: "tmdb" }));
    });

    it("asks for the TMDB key when it is missing", () => {
        const gaps = watchGaps(series({ cover: "c.jpg", tmdbId: 5 }), checks({ seasons: "notfound" }), { tmdb: false });
        expect(gaps[0]?.reason).toEqual({ kind: "key", source: "tmdb" });
    });

    it("leaves a series with id and key to the hand", () => {
        const gaps = watchGaps(series({ cover: "c.jpg", tmdbId: 5 }), checks({ seasons: "notfound" }), { tmdb: true });
        expect(gaps[0]?.reason).toEqual({ kind: "manual" });
    });

    it("leaves an anime the sources know nothing more of to the hand", () => {
        const anime = { ...entryFromProps("Anime/A.md", "Anime", { Name: "A" }), malId: 1, cover: "c.jpg" };
        expect(watchGaps(anime, checks({ seasons: "notfound" }), { tmdb: true })[0]?.reason).toEqual({ kind: "manual" });
    });

    it("finds a missing cover through the poster check", () => {
        const e = series({ seasons: [season("Season 1", "2020-01-01")] });
        expect(watchGaps(e, checks({ poster: "transient" }), { tmdb: true })).toEqual(
            only({ kind: "retry" }, "cover"),
        );
    });

    it("does not count an undated newest season once the sources were asked", () => {
        const e = series({ cover: "c.jpg", seasons: [season("Season 1", "2020-01-01"), season("Season 2", "")] });
        expect(watchGaps(e, checks({ seasons: "ok", seasonDates: "notfound" }), { tmdb: true })).toEqual([]);
        expect(watchGaps(e, checks({ seasonDates: "ok" }), { tmdb: true })).toEqual([]);
    });

    it("counts an undated newest season that was never asked or failed", () => {
        const e = series({ cover: "c.jpg", seasons: [season("Season 1", "2020-01-01"), season("Season 2", "")] });
        expect(watchGaps(e, checks({}), { tmdb: true })).toEqual(only({ kind: "never" }, "seasonDates"));
        expect(watchGaps(e, checks({ seasonDates: "transient" }), { tmdb: true })).toEqual(
            only({ kind: "retry" }, "seasonDates"),
        );
    });

    it("counts an undated earlier season", () => {
        const e = series({ cover: "c.jpg", seasons: [season("Season 1", ""), season("Season 2", "2021-01-01")] });
        expect(watchGaps(e, checks({ seasons: "ok", seasonDates: "transient" }), { tmdb: true })).toEqual(
            only({ kind: "retry" }, "seasonDates"),
        );
        expect(watchGaps(e, checks({ seasonDates: "notfound" }), { tmdb: true })[0]?.gap).toBe("seasonDates");
    });

    it("gives a film only a cover gap", () => {
        const film = { ...entryFromProps("Movies/F.md", "Movie", { Name: "F" }), imdbId: "tt2" };
        expect(watchGaps(film, checks({}), { tmdb: true }).map((g) => g.gap)).toEqual(["cover"]);
    });

    it("finds nothing without a source id", () => {
        expect(watchGaps(entryFromProps("Series/Y.md", "Series", { Name: "Y" }), checks({}), { tmdb: true })).toEqual([]);
    });
});

describe("undatedSeasons", () => {
    it("ignores the last season", () => {
        expect(undatedSeasons([season("1", "2020-01-01"), season("2", "")])).toBe(false);
        expect(undatedSeasons([season("1", ""), season("2", "2020-01-01")])).toBe(true);
        expect(undatedSeasons([])).toBe(false);
    });
});

describe("watchGaps with a lock", () => {
    it("misses no seasons when the user keeps them empty", () => {
        expect(watchGaps(series({ cover: "c.jpg", seasonsLocked: true }), checks({}), { tmdb: true })).toEqual([]);
    });

    it("still misses dates of the seasons it keeps", () => {
        const gaps = watchGaps(series({ cover: "c.jpg", seasonsLocked: true, seasons: [season("A", ""), season("B", "")] }), checks({}), { tmdb: true });
        expect(gaps.map((g) => g.gap)).toEqual(["seasonDates"]);
    });
});
