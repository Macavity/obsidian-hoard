import { describe, expect, it } from "vitest";
import { isRecord } from "../../../shared/util/isRecord";
import { movie, series } from "./entryFakes";
import { entryFromProps, entryToProps } from "./entryProps";

describe("entryFromProps", () => {
    it("reads and writes Platform as a list", () => {
        expect(entryFromProps("Movie/Dark", "Movie", { Name: "Dark", Platform: "Netflix" }).platform).toEqual(["Netflix"]);
        const props = entryToProps({ ...movie(), category: ["Drama"], platform: ["Netflix", "Blu-ray"] });
        expect(props.Platform).toEqual(["Netflix", "Blu-ray"]);
        expect(Object.keys(props).indexOf("Platform")).toBe(Object.keys(props).indexOf("Category") + 1);
        expect("Platform" in entryToProps({ ...movie(), platform: [] })).toBe(false);
    });

    it("treats a missing and an empty priority both as none", () => {
        expect(entryFromProps("Movie/Heat", "Movie", {}).priority).toBe("");
        expect(entryFromProps("Movie/Heat", "Movie", { Priority: "" }).priority).toBe("");
    });

    it("drops only the unreadable field", () => {
        const e = entryFromProps("Movie/Heat", "Movie", { Rating: "abc", Status: "Completed" });
        expect(e.rating).toBe(0);
        expect(e.status).toBe("Completed");
    });

    it("reads seasons as nested objects with range texts", () => {
        const e = entryFromProps("Series/Dark", "Series", {
            Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-4, 7", Skipped: "9" }],
        });
        expect(e.seasons[0]).toMatchObject({ episodes: 10, watched: [1, 2, 3, 4, 7], skipped: [9] });
    });

    it("keeps status as stored even when the release date has passed", () => {
        const e = entryFromProps("Movie/X", "Movie", { Status: "To be released", "Release Date": "2020-01-01" });
        expect(e.status).toBe("To be released");
    });

    it("keeps To be released when the release date is empty or deleted (entries-from-notes G6)", () => {
        const empty = entryFromProps("Movie/X", "Movie", { Status: "To be released", "Release Date": "" });
        const deleted = entryFromProps("Movie/X", "Movie", { Status: "To be released" });
        expect(empty.status).toBe("To be released");
        expect(empty.releaseDate).toBe("");
        expect(deleted.status).toBe("To be released");
        expect(deleted.releaseDate).toBe("");
    });

    it("gives a minimal note its defaults", () => {
        expect(entryFromProps("Series/Minimal Entry", "Series", { Name: "Minimal Entry" })).toEqual({
            id: "Series/Minimal Entry",
            name: "Minimal Entry",
            type: "Series",
            status: "Plan to watch",
            priority: "",
            rating: 0,
            runtime: 0,
            dateStarted: "",
            dateFinished: "",
            dateAdded: "",
            dateModified: "",
            lastWatched: "",
            favorite: false,
            dateFavorited: "",
            releaseDate: "",
            url: "",
            cover: "",
            category: [],
            platform: [],
            imdbId: "",
            tmdbId: 0,
            malId: 0,
            director: [],
            cast: [],
            studio: [],
            trailer: "",
            communityRating: 0,
            addedDirector: [],
            addedCast: [],
            seasons: [],
            seasonsLocked: false,
            history: [],
        });
    });

    it("names an entry after its file when Name is missing or empty", () => {
        expect(entryFromProps("Movie/Arrival", "Movie", { Status: "Watching" }).name).toBe("Arrival");
        expect(entryFromProps("Movie/Arrival", "Movie", { Name: "" }).name).toBe("Arrival");
        expect(entryFromProps("Movie/Arrival", "Movie", { Name: ["x"] }).name).toBe("Arrival");
    });

    it("reads text written as a number or date as text", () => {
        expect(entryFromProps("Movie/1917", "Movie", { Name: 1917 }).name).toBe("1917");
        expect(entryFromProps("Movie/X", "Movie", { "Date Started": "2026-01-05" }).dateStarted).toBe("2026-01-05");
    });

    it("reads an unreadable rating as unrated and keeps the other fields", () => {
        const e = entryFromProps("Series/S", "Series", { Rating: "sehr gut", Status: "Watching", Runtime: 45 });
        expect(e).toMatchObject({ rating: 0, status: "Watching", runtime: 45 });
    });

    it("keeps a status outside the vocabulary as written", () => {
        expect(entryFromProps("Movie/X", "Movie", { Status: "watching" }).status).toBe("watching");
    });

    it("reads an unreadable or empty status as Plan to watch", () => {
        expect(entryFromProps("Movie/X", "Movie", { Status: ["x"] }).status).toBe("Plan to watch");
        expect(entryFromProps("Movie/X", "Movie", { Status: "" }).status).toBe("Plan to watch");
    });

    it("takes the type from the folder, never from the Type property", () => {
        expect(entryFromProps("Movie/X", "Movie", { Type: "Series" }).type).toBe("Movie");
    });

    it("reads every plain field", () => {
        const e = entryFromProps("Movie/Heat", "Movie", {
            Name: "Heat", Status: "Completed", Priority: "High", Rating: 4.5, Runtime: 170,
            "Date Started": "2026-01-01", "Date Finished": "2026-01-02", "Date Added": "2025-12-01T10:00:00.000Z",
            "Date Modified": "2026-01-02T10:00:00.000Z", "Release Date": "1995-12-15", URL: "https://example.org",
            Cover: "https://example.org/c.jpg", Category: ["Crime"],
        });
        expect(e).toEqual(movie({
            name: "Heat", status: "Completed", priority: "High", rating: 4.5, runtime: 170,
            dateStarted: "2026-01-01", dateFinished: "2026-01-02", dateAdded: "2025-12-01T10:00:00.000Z",
            dateModified: "2026-01-02T10:00:00.000Z", releaseDate: "1995-12-15", url: "https://example.org",
            cover: "https://example.org/c.jpg", category: ["Crime"],
        }));
    });

    it("never throws on a non-record", () => {
        expect(entryFromProps("Movie/X", "Movie", null).name).toBe("X");
        expect(entryFromProps("Movie/X", "Movie", "garbage").status).toBe("Plan to watch");
        expect(entryFromProps("Movie/X", "Movie", [1, 2]).rating).toBe(0);
    });

    describe("seasons", () => {
        it("reads a season's MAL ID, 0 when unreadable, and writes it only with a value", () => {
            const e = entryFromProps("Anime/M", "Anime", {
                Seasons: [
                    { Name: "Season 1", Episodes: 13, "MAL ID": 40496 },
                    { Name: "Season 2", Episodes: 12, "MAL ID": "abc" },
                ],
            });
            expect(e.seasons.map((s) => s.malId)).toEqual([40496, 0]);
            expect(entryToProps(e).Seasons).toEqual([
                { Name: "Season 1", Episodes: 13, "MAL ID": 40496 },
                { Name: "Season 2", Episodes: 12 },
            ]);
        });

        it("reads two seasons with their own progress and skip lists", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [
                    { Name: "Season 1", Episodes: 9, Watched: "1-3" },
                    { Name: "Season 2", Episodes: 10, Skipped: "4, 7", "Release Date": "2027-03-01" },
                ],
            });
            expect(e.seasons).toEqual([
                { name: "Season 1", episodes: 9, watched: [1, 2, 3], skipped: [], releaseDate: "", malId: 0 },
                { name: "Season 2", episodes: 10, watched: [], skipped: [4, 7], releaseDate: "2027-03-01", malId: 0 },
            ]);
        });

        it("keeps watched numbers beyond the episode count", () => {
            const e = entryFromProps("Series/S", "Series", { Seasons: [{ Name: "S1", Episodes: 9, Watched: "1-3, 12" }] });
            expect(e.seasons[0]?.watched).toEqual([1, 2, 3, 12]);
        });

        it("reads an unreadable range text as nothing, for that field only", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [{ Name: "S1", Episodes: 9, Watched: "1-", Skipped: "2" }, { Name: "S2", Episodes: 4, Watched: "1-2" }],
            });
            expect(e.seasons.map((s) => [s.watched, s.skipped])).toEqual([[[], [2]], [[1, 2], []]]);
            const f = entryFromProps("Series/S", "Series", { Seasons: [{ Name: "S1", Episodes: 9, Watched: "1", Skipped: "x" }] });
            expect(f.seasons[0]).toMatchObject({ watched: [1], skipped: [] });
        });

        it("reads a range written as a number", () => {
            const e = entryFromProps("Series/S", "Series", { Seasons: [{ Name: "S1", Episodes: 9, Watched: 3 }] });
            expect(e.seasons[0]?.watched).toEqual([3]);
        });

        it("drops an element without a name or a count", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [{ Episodes: 4 }, { Name: "S2" }, { Name: "S3", Episodes: "many" }, "S4: 3", { Name: "S5", Episodes: 2 }],
            });
            expect(e.seasons.map((s) => s.name)).toEqual(["S5"]);
        });

        it("drops an element with a negative or fractional count", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [{ Name: "S1", Episodes: -1 }, { Name: "S2", Episodes: 2.5 }, { Name: "S3", Episodes: 0 }],
            });
            expect(e.seasons.map((s) => s.name)).toEqual(["S3"]);
        });

        it("reads all seasons as unreadable when a count exceeds the limit", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [{ Name: "S1", Episodes: 3 }, { Name: "S2", Episodes: 10_001 }],
            });
            expect(e.seasons).toEqual([]);
        });

        it("reads all seasons as unreadable when a skipped episode lies beyond its season", () => {
            const e = entryFromProps("Series/S", "Series", {
                Seasons: [{ Name: "S1", Episodes: 3 }, { Name: "S2", Episodes: 4, Skipped: "5" }],
            });
            expect(e.seasons).toEqual([]);
        });

        it("reads a Seasons value that is no list as none", () => {
            expect(entryFromProps("Series/S", "Series", { Seasons: "Season 1: 12" }).seasons).toEqual([]);
        });

        it("reads a series without a season list as having no seasons, whatever Total Episodes says", () => {
            expect(entryFromProps("Series/S", "Series", { "Total Episodes": 12 }).seasons).toEqual([]);
            expect(entryFromProps("Series/S", "Series", { "Total Episodes": 12, Seasons: [] }).seasons).toEqual([]);
            expect(entryFromProps("Series/S", "Series", { "Total Episodes": 12, Seasons: null }).seasons).toEqual([]);
        });

        it("reads a note the same with and without the former derived keys", () => {
            const base = { Name: "Dark", Status: "Watching", Seasons: [{ Name: "Season 1", Episodes: 10, Watched: "1-2" }] };
            expect(entryFromProps("Series/Dark", "Series", { ...base, Progress: 99, "Total Episodes": 99 })).toEqual(
                entryFromProps("Series/Dark", "Series", base),
            );
        });

        it("gives a movie no seasons", () => {
            expect(entryFromProps("Movie/X", "Movie", { Seasons: [{ Name: "S1", Episodes: 3 }] }).seasons).toEqual([]);
        });
    });
});

describe("entryToProps", () => {
    it("writes the always-present set of a minimal movie in order", () => {
        const props = entryToProps(movie({ dateAdded: "a", dateModified: "m" }));
        expect(props).toEqual({
            Name: "Heat", Type: "Movie", Status: "Plan to watch", Rating: 0, Runtime: 0,
            "Date Started": null, "Date Finished": null, "Date Added": "a", "Date Modified": "m",
        });
        expect(Object.keys(props)).toEqual([
            "Name", "Type", "Status", "Rating", "Runtime", "Date Started", "Date Finished", "Date Added", "Date Modified",
        ]);
    });

    it("writes neither Progress nor Total Episodes", () => {
        for (const props of [entryToProps(series([{ episodes: 10, watched: [1, 2] }])), entryToProps(series([], { type: "Anime" }))]) {
            expect(props).not.toHaveProperty("Progress");
            expect(props).not.toHaveProperty("Total Episodes");
        }
        expect(Object.keys(entryToProps(series()))).toEqual([
            "Name", "Type", "Status", "Rating", "Runtime", "Date Started", "Date Finished", "Date Added", "Date Modified",
        ]);
    });

    it("writes a full series in the fixed order", () => {
        const e = series(
            [{ episodes: 10, watched: [1, 2, 3, 4, 7], skipped: [9] }, { name: "Part 2", episodes: 8, releaseDate: "2027-03-01" }],
            {
                priority: "High", rating: 4, runtime: 50, dateStarted: "2026-01-01", dateFinished: "2026-02-01",
                dateAdded: "a", dateModified: "m", releaseDate: "2016-12-01", cover: "c", url: "u",
            },
        );
        const props = entryToProps(e);
        expect(Object.keys(props)).toEqual([
            "Name", "Type", "Status", "Priority", "Rating", "Runtime", "Date Started",
            "Date Finished", "Date Added", "Date Modified", "Release Date", "Cover", "URL", "Seasons",
        ]);
        expect(props).toMatchObject({
            Priority: "High", "Date Started": "2026-01-01", "Release Date": "2016-12-01",
            Seasons: [
                { Name: "Season 1", Episodes: 10, Watched: "1-4, 7", Skipped: "9" },
                { Name: "Part 2", Episodes: 8, "Release Date": "2027-03-01" },
            ],
        });
    });

    it("writes the season object keys in order, only with value", () => {
        const props = entryToProps(series([{ episodes: 4, watched: [1], skipped: [2], releaseDate: "2020-01-01" }, { episodes: 3 }]));
        expect(props.Seasons).toEqual([
            { Name: "Season 1", Episodes: 4, Watched: "1", Skipped: "2", "Release Date": "2020-01-01" },
            { Name: "Season 2", Episodes: 3 },
        ]);
        const seasons: unknown[] = Array.isArray(props.Seasons) ? props.Seasons : [];
        const first = seasons[0];
        expect(isRecord(first) ? Object.keys(first) : []).toEqual(["Name", "Episodes", "Watched", "Skipped", "Release Date"]);
    });

    it("writes no movie progress", () => {
        expect(entryToProps(movie({ status: "Completed" }))).not.toHaveProperty("Progress");
    });

    it("round-trips the source ids, overrides and hand-added names", () => {
        const e = movie({
            category: ["Sci-Fi", "Rewatch"], imdbId: "tt0113277", tmdbId: 949, malId: 5, director: ["Michael Mann"], cast: ["Al Pacino"],
            studio: ["Warner"], trailer: "https://t.example/v", communityRating: 8.3, addedDirector: ["Me"], addedCast: ["You"],
        });
        const props = entryToProps(e);
        expect(props).toMatchObject({ Category: ["Sci-Fi", "Rewatch"], "IMDb ID": "tt0113277", "TMDB ID": 949, "MAL ID": 5, Director: ["Michael Mann"], Cast: ["Al Pacino"], Studio: ["Warner"], Trailer: "https://t.example/v", "Community Rating": 8.3, "Added Director": ["Me"], "Added Cast": ["You"] });
        expect(entryFromProps(e.id, e.type, props)).toEqual(e);
    });

    it("writes no property for empty source fields", () => {
        const keys = Object.keys(entryToProps(movie()));
        for (const key of ["Category", "IMDb ID", "TMDB ID", "MAL ID", "Director", "Cast", "Studio", "Trailer", "Community Rating", "Added Director", "Added Cast"]) {
            expect(keys).not.toContain(key);
        }
    });

    it("reads a single value as a one-element list and drops what is no text", () => {
        const e = entryFromProps("Movie/Heat", "Movie", { Category: "Crime", Director: ["A", 7, null, " ", { x: 1 }], Cast: { x: 1 } });
        expect(e.category).toEqual(["Crime"]);
        expect(e.director).toEqual(["A", "7"]);
        expect(e.cast).toEqual([]);
    });

    it("reads ids tolerantly and costs only the unreadable field", () => {
        const e = entryFromProps("Movie/Heat", "Movie", { "TMDB ID": "949", "MAL ID": "abc", "IMDb ID": "tt1", "Community Rating": "high" });
        expect(e).toMatchObject({ tmdbId: 949, malId: 0, imdbId: "tt1", communityRating: 0 });
    });

    it("round-trips through entryFromProps", () => {
        const e = series(
            [{ episodes: 10, watched: [1, 2, 3, 12], skipped: [9] }, { episodes: 8, releaseDate: "2027-03-01" }],
            { priority: "Low", rating: 3, runtime: 24, dateAdded: "a", dateModified: "m", url: "u", cover: "c" },
        );
        expect(entryFromProps(e.id, e.type, entryToProps(e))).toEqual(e);
        const m = movie({ status: "Completed", dateFinished: "2026-01-01", releaseDate: "1995-12-15" });
        expect(entryFromProps(m.id, m.type, entryToProps(m))).toEqual(m);
    });
});

describe("favourite and last watched", () => {
    it("reads and writes the favourite and last watched properties", () => {
        const e = entryFromProps("Movie/Heat", "Movie", { Name: "Heat", Favorite: true, "Date Favorited": "2026-01-02T03:04:05.000Z", "Last Watched": "2026-02-01T10:00:00.000Z" });
        expect(e).toMatchObject({ favorite: true, dateFavorited: "2026-01-02T03:04:05.000Z", lastWatched: "2026-02-01T10:00:00.000Z" });
        expect(entryToProps(e)).toMatchObject({ Favorite: true, "Date Favorited": "2026-01-02T03:04:05.000Z", "Last Watched": "2026-02-01T10:00:00.000Z" });
        const props = entryToProps({ ...e, favorite: false, dateFavorited: "" });
        expect(props).not.toHaveProperty("Favorite");
        expect(props).not.toHaveProperty("Date Favorited");
    });

    it("reads a broken favourite as none", () => {
        expect(entryFromProps("Movie/Heat", "Movie", { Name: "Heat", Favorite: "yes" }).favorite).toBe(false);
    });

    it("leaves out Last Watched and Date Favorited when empty", () => {
        const props = entryToProps(movie());
        expect(props).not.toHaveProperty("Last Watched");
        expect(props).not.toHaveProperty("Date Favorited");
        expect(props).not.toHaveProperty("Favorite");
    });

    it("reads History tolerantly and writes it back only when present", () => {
        const line = "2026-11-29 19:04 · rating · 8";
        const e = entryFromProps("Series/Dark", "Series", { Name: "Dark", History: [line, 5, "junk"] });
        expect(e.history).toEqual([{ at: "2026-11-29 19:04", action: "rating", detail: "8" }]);
        expect(entryToProps(e).History).toEqual([line]);
        expect("History" in entryToProps({ ...e, history: [] })).toBe(false);
    });
});

describe("seasons locked", () => {
    it("reads only true, and never for a film", () => {
        expect(entryFromProps("Series/Dark", "Series", { "Seasons Locked": true }).seasonsLocked).toBe(true);
        expect(entryFromProps("Series/Dark", "Series", { "Seasons Locked": "yes" }).seasonsLocked).toBe(false);
        expect(entryFromProps("Series/Dark", "Series", {}).seasonsLocked).toBe(false);
        expect(entryFromProps("Movie/Heat", "Movie", { "Seasons Locked": true }).seasonsLocked).toBe(false);
    });

    it("writes it only when set, after Seasons", () => {
        const props = entryToProps(series([{ episodes: 12 }], { seasonsLocked: true }));
        expect(props["Seasons Locked"]).toBe(true);
        expect(Object.keys(props).indexOf("Seasons Locked")).toBe(Object.keys(props).indexOf("Seasons") + 1);
        expect(entryToProps(series([{ episodes: 12 }]))).not.toHaveProperty("Seasons Locked");
        expect(entryToProps(movie({ seasonsLocked: true }))).not.toHaveProperty("Seasons Locked");
    });
});
