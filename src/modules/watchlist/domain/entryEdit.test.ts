import { describe, expect, it } from "vitest";
import { applyEdit, withFavorite } from "./entryEdit";
import { movie, series } from "./entryFakes";
import { parseSeasonLines } from "./seasonText";

const TODAY = "2026-11-24";

describe("applyEdit (edit form R1, R5–R7)", () => {
    it("changes only the edited fields and keeps everything the form does not show", () => {
        const e = series([{ episodes: 10, watched: [1, 2] }], { status: "Watching", rating: 4, priority: "High", runtime: 45 });
        expect(applyEdit(e, { runtime: 50 }, TODAY)).toEqual({ ...e, runtime: 50 });
    });

    it("takes name, url and an emptied cover", () => {
        const e = movie({ cover: "https://example.com/a.jpg" });
        expect(applyEdit(e, { name: "Heat (1995)", url: "https://x", cover: "" }, TODAY)).toMatchObject({ name: "Heat (1995)", url: "https://x", cover: "" });
    });

    it("takes category and trailer", () => {
        expect(applyEdit(movie(), { category: ["Crime"], trailer: "https://t" }, TODAY)).toMatchObject({ category: ["Crime"], trailer: "https://t" });
    });

    it("keeps seasons and progress when a series becomes an anime", () => {
        const e = series([{ episodes: 26, watched: [1, 2, 3] }], { name: "Cowboy Bebop" });
        expect(applyEdit(e, { type: "Anime" }, TODAY)).toEqual({ ...e, type: "Anime" });
    });

    it("drops the seasons of a series that becomes a film", () => {
        const e = series([{ episodes: 10, watched: [1] }]);
        expect(applyEdit(e, { type: "Movie", seasons: parseSeasonLines("Season 1: 12") }, TODAY).seasons).toEqual([]);
    });

    it("gives a film that becomes a series the seasons typed for it", () => {
        const e = movie({ status: "Watching" });
        const after = applyEdit(e, { type: "Series", seasons: parseSeasonLines("Season 1: 8") }, TODAY);
        expect(after.seasons).toEqual([{ name: "Season 1", episodes: 8, watched: [], skipped: [], releaseDate: "" }]);
    });

    it("keeps a completed series fully ticked when its episode count grows (R6)", () => {
        const e = series([{ episodes: 10, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }], { status: "Completed" });
        const after = applyEdit(e, { seasons: parseSeasonLines("Season 1: 12") }, TODAY);
        expect(after.seasons[0]?.watched).toHaveLength(12);
        expect(after.status).toBe("Completed");
    });

    it("keeps the progress of a series that is not completed (R6)", () => {
        const e = series([{ episodes: 10, watched: [1, 2, 3, 4] }]);
        expect(applyEdit(e, { seasons: parseSeasonLines("Season 1: 12") }, TODAY).seasons[0]?.watched).toEqual([1, 2, 3, 4]);
    });

    it("lets each season keep the progress of the season at its position (R7)", () => {
        const e = series([{ episodes: 9, watched: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { episodes: 10, watched: [1, 2] }]);
        const renamed = applyEdit(e, { seasons: parseSeasonLines("Season 1: 9\nPart 2: 10") }, TODAY);
        expect(renamed.seasons.map((s) => [s.name, s.watched])).toEqual([["Season 1", [1, 2, 3, 4, 5, 6, 7, 8, 9]], ["Part 2", [1, 2]]]);
        const removed = applyEdit(e, { seasons: parseSeasonLines("Season 1: 9") }, TODAY);
        expect(removed.seasons).toHaveLength(1);
    });

    it("leaves the entry's own release date alone when a season gets one (R2)", () => {
        const e = series([{ episodes: 10 }], { releaseDate: "2020-01-01" });
        const after = applyEdit(e, { seasons: parseSeasonLines("Season 1: 10\nSeason 3: 10 [2027-03-01]") }, TODAY);
        expect(after.releaseDate).toBe("2020-01-01");
        expect(after.seasons[1]?.releaseDate).toBe("2027-03-01");
    });
});

describe("withFavorite", () => {
    const now = new Date("2026-03-01T12:00:00.000Z");

    it("sets the favourite with the time it was set", () => {
        expect(withFavorite(movie(), true, now)).toMatchObject({ favorite: true, dateFavorited: now.toISOString() });
    });

    it("keeps the first date of an entry that already is a favourite", () => {
        const fav = movie({ favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z" });
        expect(withFavorite(fav, true, now).dateFavorited).toBe("2026-01-01T00:00:00.000Z");
    });

    it("clears favourite and date, and changes nothing else", () => {
        const fav = movie({ favorite: true, dateFavorited: "2026-01-01T00:00:00.000Z", rating: 4 });
        expect(withFavorite(fav, false, now)).toEqual({ ...fav, favorite: false, dateFavorited: "" });
    });
});
