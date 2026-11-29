import { describe, expect, it } from "vitest";
import { season } from "./entryFakes";
import { newEntry } from "./newEntry";

const NOW = new Date(2026, 10, 24, 15, 30);
const TODAY = "2026-11-24";
const on = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: true };
const off = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: false };

describe("newEntry", () => {
    it("fills the defaults and stamps added and modified with now", () => {
        expect(newEntry({ name: "Heat", type: "Movie" }, on, NOW)).toEqual({
            id: "Movie/Heat",
            name: "Heat",
            type: "Movie",
            status: "Plan to watch",
            priority: "",
            rating: 0,
            runtime: 0,
            dateStarted: "",
            dateFinished: "",
            dateAdded: NOW.toISOString(),
            dateModified: NOW.toISOString(),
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

    it("derives the id from the safe name, unless one is given", () => {
        expect(newEntry({ name: "Fate/Zero: Part 1?", type: "Series" }, on, NOW)).toMatchObject({
            id: "Series/Fate-Zero- Part 1-",
            name: "Fate/Zero: Part 1?",
        });
        expect(newEntry({ name: "Dark", type: "Series", id: "Series/Dark 2" }, on, NOW).id).toBe("Series/Dark 2");
    });

    it("keeps the fields of the draft", () => {
        const e = newEntry({ name: "Dark", type: "Series", priority: "Medium", rating: 4, runtime: 50, url: "u" }, on, NOW);
        expect(e).toMatchObject({ priority: "Medium", rating: 4, runtime: 50, url: "u", status: "Plan to watch" });
    });

    it("does not let an undefined draft field wipe a default", () => {
        const draft = { name: "Dark", type: "Series" as const, status: undefined, seasons: undefined };
        expect(newEntry(draft, on, NOW)).toMatchObject({ status: "Plan to watch", seasons: [] });
    });

    describe("added as Completed", () => {
        const chernobyl = { name: "Chernobyl", type: "Series" as const, status: "Completed", priority: "High", seasons: [season({ episodes: 5 })] };

        it("ticks every episode, stamps today and clears the priority", () => {
            const e = newEntry(chernobyl, on, NOW);
            expect(e.seasons[0]?.watched).toEqual([1, 2, 3, 4, 5]);
            expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, priority: "" });
        });

        it("leaves the finish date empty when that rule is off", () => {
            const e = newEntry(chernobyl, off, NOW);
            expect(e.seasons[0]?.watched).toEqual([1, 2, 3, 4, 5]);
            expect(e.dateFinished).toBe("");
        });

        it("stamps a movie only when the rule is on", () => {
            expect(newEntry({ name: "Heat", type: "Movie", status: "Completed", priority: "High" }, on, NOW)).toMatchObject({
                dateFinished: TODAY,
                priority: "",
            });
            expect(newEntry({ name: "Heat", type: "Movie", status: "Completed" }, off, NOW).dateFinished).toBe("");
        });

        it("has nothing to tick and no finish date with 0 episodes", () => {
            const e = newEntry({ name: "Chernobyl", type: "Series", status: "Completed" }, on, NOW);
            expect(e).toMatchObject({ seasons: [], dateFinished: "" });
        });

        it("ticks no unreleased season", () => {
            const e = newEntry({ ...chernobyl, seasons: [season({ episodes: 2 }), season({ episodes: 3, releaseDate: "2027-01-01" })] }, on, NOW);
            expect(e.seasons.map((s) => s.watched)).toEqual([[1, 2], []]);
        });
    });

    describe("with a future release date", () => {
        it("forces To be released", () => {
            const e = newEntry({ name: "Heat", type: "Movie", status: "Plan to watch", releaseDate: "2027-05-01" }, on, NOW);
            expect(e).toMatchObject({ status: "To be released", releaseDate: "2027-05-01" });
        });

        it("keeps the season of a series without its own date", () => {
            const e = newEntry({ name: "Dark", type: "Series", releaseDate: "2027-05-01", seasons: [season({ episodes: 8 })] }, on, NOW);
            expect(e.status).toBe("To be released");
            expect(e.seasons[0]?.releaseDate).toBe("");
        });

        it("wins over Completed but keeps the ticks, the finish date and the priority", () => {
            const e = newEntry(
                { name: "Dark", type: "Series", status: "Completed", priority: "High", releaseDate: "2027-05-01", seasons: [season({ episodes: 8 })] },
                on,
                NOW,
            );
            expect(e).toMatchObject({ status: "To be released", dateFinished: TODAY, priority: "High" });
            expect(e.seasons[0]?.watched).toHaveLength(8);
        });

        it("keeps the chosen status for today or a past date", () => {
            expect(newEntry({ name: "Heat", type: "Movie", status: "Watching", releaseDate: TODAY }, on, NOW).status).toBe("Watching");
        });
    });
});
