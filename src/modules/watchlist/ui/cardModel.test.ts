import { describe, expect, expectTypeOf, it } from "vitest";
import { movie, series } from "../domain/entryFakes";
import type { WatchEntry, WatchStatus } from "../domain/model";
import { type CardSettings, missingPartCard, orderNewestFirst, toCardModel } from "./cardModel";

const TODAY = "2026-11-25";

function settings(over: Partial<CardSettings> = {}): CardSettings {
    return {
        typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75" },
        statusColors: {
            "Watching": "#1D9E75",
            "Plan to watch": "#00A9A5",
            "Completed": "#378ADD",
            "To be released": "#E8873A",
            "Dropped": "#E24B4A",
        },
        coloredTypeBadges: true,
        ...over,
    };
}

describe("toCardModel", () => {
    it("shows title, type badge in the type colour, year and status badge (R3)", () => {
        const e = series([{ episodes: 9 }], { id: "Series/Severance", name: "Severance", status: "Watching", releaseDate: "2022-02-18" });
        expect(toCardModel(e, settings({ statusColors: { ...settings().statusColors, Watching: "#123456" } }), TODAY)).toEqual({
            id: "Series/Severance",
            title: "Severance",
            year: "2022",
            coverUrl: "",
            badge: { text: "Series", color: "#BA7517", colored: true },
            status: { text: "Watching", color: "#123456" },
            progress: 0,
            placeholderColor: "#BA7517",
        });
    });

    it("colors the type badge from the settings and obeys the switch", () => {
        const m = toCardModel(series([], { name: "Dark" }), settings({ typeColors: { ...settings().typeColors, Series: "#111111" }, coloredTypeBadges: false }), TODAY);
        expect(m.badge).toMatchObject({ color: "#111111", colored: false });
        expect(m.placeholderColor).toBe("#111111");
    });

    it("leaves out year and status badge for no release date and a status outside the vocabulary", () => {
        const m = toCardModel(movie({ releaseDate: "", status: "Rewatching" }), settings(), TODAY);
        expect(m.year).toBe("");
        expect(m.status).toBeUndefined();
    });

    it("shows To be released without a release date in its status colour (entries-from-notes G6)", () => {
        const m = toCardModel(movie({ status: "To be released", releaseDate: "" }), settings(), TODAY);
        expect(m.year).toBe("");
        expect(m.status).toMatchObject({ color: "#E8873A" });
    });

    it("takes the year only from a date that starts with four digits", () => {
        expect(toCardModel(movie({ releaseDate: "1995-12-15" }), settings(), TODAY).year).toBe("1995");
        expect(toCardModel(movie({ releaseDate: "12/15/1995" }), settings(), TODAY).year).toBe("");
    });

    it("passes the cover through; the card loads only http addresses (R4)", () => {
        expect(toCardModel(movie({ cover: "https://example.com/a.jpg" }), settings(), TODAY).coverUrl).toBe("https://example.com/a.jpg");
        expect(toCardModel(movie({ cover: "none" }), settings(), TODAY).coverUrl).toBe("none");
    });

    it("shows watched over counting episodes, skipped ones left out (R5)", () => {
        const e = series([{ episodes: 20, skipped: [19, 20], watched: [1, 2, 3, 4, 5, 6, 7, 8, 9] }]);
        expect(toCardModel(e, settings(), TODAY).progress).toBe(50);
    });

    it("fills the bar for Completed and has none without counting episodes or for a film (R5, A6)", () => {
        expect(toCardModel(series([{ episodes: 10 }], { status: "Completed" }), settings(), TODAY).progress).toBe(100);
        expect(toCardModel(series([], { status: "Completed" }), settings(), TODAY).progress).toBeUndefined();
        expect(toCardModel(movie({ status: "Completed" }), settings(), TODAY).progress).toBeUndefined();
    });

    it("uses the neutral colour when a colour is missing", () => {
        const partial = { ...settings(), typeColors: {} } as unknown as CardSettings;
        expect(toCardModel(movie(), partial, TODAY).badge.color).toBe("#888780");
    });
});

describe("orderNewestFirst", () => {
    const entry = (id: string, dateAdded: string): WatchEntry => movie({ id, name: id.slice(id.indexOf("/") + 1), dateAdded });

    it("shows newest first, undated last, ties by title (R2)", () => {
        const list = [
            entry("Series/Zulu", ""),
            entry("Series/alpha", ""),
            entry("Movie/Old", "2026-09-20T00:00:00Z"),
            entry("Movie/New", "2026-10-05T00:00:00Z"),
            entry("Movie/Mid", "2026-10-01T00:00:00Z"),
            entry("Movie/Broken", "not a date"),
        ];
        expect(orderNewestFirst(list).map((e) => e.name)).toEqual(["New", "Mid", "Old", "alpha", "Broken", "Zulu"]);
    });

    it("breaks a tie of equal titles by the id", () => {
        const list = [movie({ id: "Series/Dark", name: "Dark" }), movie({ id: "Movie/Dark", name: "dark" })];
        expect(orderNewestFirst(list).map((e) => e.id)).toEqual(["Movie/Dark", "Series/Dark"]);
    });

    it("does not change the list it was given", () => {
        const list = [entry("Movie/A", "2020-01-01T00:00:00Z"), entry("Movie/B", "2021-01-01T00:00:00Z")];
        orderNewestFirst(list);
        expect(list.map((e) => e.name)).toEqual(["A", "B"]);
    });
});

describe("status names", () => {
    it("are the same in the watchlist rules and in the colour settings", () => {
        // two literal lists, one per module; a status added to only one of them fails the typecheck here
        expectTypeOf<keyof CardSettings["statusColors"]>().toEqualTypeOf<WatchStatus>();
    });
});

describe("missingPartCard", () => {
    it("shows a collection part as a film that is not added yet", () => {
        const part = { tmdbId: 604, title: "The Matrix Reloaded", releaseDate: "2003-05-15", posterUrl: "https://img/r.jpg", ownedId: null };
        expect(missingPartCard(part, settings({ coloredTypeBadges: false }))).toEqual({
            id: "tmdb:604",
            title: "The Matrix Reloaded",
            year: "2003",
            coverUrl: "https://img/r.jpg",
            badge: { text: "Movie", color: "#378ADD", colored: false },
            status: { text: "Not added", color: "#888780" },
            placeholderColor: "#378ADD",
        });
    });
});
