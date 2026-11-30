import { describe, expect, it } from "vitest";
import { movie, series } from "../domain/entryFakes";
import { type RowSettings, toRowModel } from "./rowModel";

const TODAY = "2026-11-26";

function settings(over: Partial<RowSettings> = {}): RowSettings {
    return {
        typeColors: { Movie: "#m", Series: "#s", Anime: "#a", Comics: "#c", Books: "#b" },
        statusColors: { "Watching": "#1", "Plan to watch": "#2", "Completed": "#3", "To be released": "#4", "Dropped": "#5" },
        coloredTypeBadges: false,
        priorities: [{ name: "High", color: "#f00" }],
        ratingTiers: [1, 2, 3, 4, 5].map((n) => ({ label: `T${n}`, color: `#t${n}` })),
        dateFormat: "european",
        ...over,
    };
}

describe("toRowModel", () => {
    it("carries badge, year, status and the formatted start date", () => {
        const row = toRowModel(movie({ releaseDate: "1995-12-15", dateStarted: "2026-01-05", status: "Watching" }), settings(), TODAY);
        expect(row).toMatchObject({
            id: "Movie/Heat",
            title: "Heat",
            badge: { text: "Movie", color: "#m", colored: false },
            year: "1995",
            started: "05/01/2026",
            recentlyArrived: false,
            status: { text: "Watching", color: "#1", colored: false },
        });
        expect(row.priority).toBeUndefined();
        expect(row.rating).toBeUndefined();
    });

    it("colours priority by the settings and rating by its tier, a half star taking the tier above", () => {
        const row = toRowModel(movie({ priority: "High", rating: 3.5 }), settings({ coloredTypeBadges: true }), TODAY);
        expect(row.priority).toEqual({ text: "High", color: "#f00" });
        expect(row.rating).toEqual({ value: 3.5, color: "#t4" });
        expect(row.status?.colored).toBe(true);
    });

    it("uses the neutral colour for a priority the settings lack", () => {
        expect(toRowModel(movie({ priority: "Someday" }), settings(), TODAY).priority).toEqual({ text: "Someday", color: "#888780" });
    });

    it("marks a release of the last seven days and shows a series' progress", () => {
        const row = toRowModel(series([{ episodes: 4, watched: [1, 2] }], { releaseDate: "2026-11-24" }), settings(), TODAY);
        expect(row.recentlyArrived).toBe(true);
        expect(row.progress).toBe(50);
    });
});
