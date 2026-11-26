import { describe, expect, it } from "vitest";
import { rewriteOwnProps } from "./rewriteProps";

const TODAY = "2026-11-26";

function rewritten(raw: Record<string, unknown>, id = "Movie/Heat"): Record<string, unknown> {
    const out = { ...raw };
    rewriteOwnProps(out, id, id.startsWith("Movie/") ? "Movie" : "Series", TODAY);
    return out;
}

describe("rewriteOwnProps", () => {
    it("leaves a value alone that reads the same as no value", () => {
        expect(rewritten({ Rating: "oops", Runtime: [1], Cover: 5 })).toMatchObject({ Rating: "oops", Runtime: [1], Cover: "5" });
    });

    it("writes a value the reader understood in its written form, and an empty one as the encoder writes it", () => {
        expect(rewritten({ Status: 5, "TMDB ID": "7", Rating: null, "Date Started": null })).toMatchObject({ Status: "5", "TMDB ID": 7, Rating: 0, "Date Started": null });
    });

    it("writes the favorite and its date together", () => {
        expect(rewritten({ Favorite: true, "Date Favorited": "2026-01-02" })).toMatchObject({ Favorite: true, "Date Favorited": "2026-01-02" });
    });

    it("adds the properties an older note lacks, in the encoder's form", () => {
        expect(rewritten({ Name: "Heat" })).toEqual({ Name: "Heat", Type: "Movie", Status: "Plan to watch", Rating: 0, Progress: 0, Runtime: 0, "Date Started": null, "Date Finished": null, "Date Added": "", "Date Modified": "" });
    });

    it("keeps a list as it is when the reader would drop or change any element", () => {
        const raw = {
            Category: ["a", { x: 1 }, ["Linked"]],
            Cast: ["A", ["Tom Hanks"]],
            Director: ["A", ""],
            Studio: [" A "],
            "Added Director": ["A", null],
            "Added Cast": ["A", true],
        };
        expect(rewritten(raw)).toMatchObject(raw);
    });

    it("writes a list whose every element was read, a number as its text", () => {
        expect(rewritten({ Category: ["Drama", 1984], Cast: ["A", "B"] })).toMatchObject({ Category: ["Drama", "1984"], Cast: ["A", "B"] });
    });

    it("writes a single name where a list is expected as a list of one", () => {
        expect(rewritten({ Cast: "Tom Hanks", Director: " Mann " })).toMatchObject({ Cast: ["Tom Hanks"], Director: " Mann " });
    });

    it("leaves values the reader cannot read: numbers and flags as text", () => {
        expect(rewritten({ Rating: "4", Runtime: "120", "Community Rating": "7.5", "TMDB ID": "x", Favorite: "true", "Date Favorited": "2026-01-02" })).toMatchObject({ Rating: "4", Runtime: "120", "Community Rating": "7.5", "TMDB ID": "x", Favorite: "true", "Date Favorited": "2026-01-02" });
    });

    it("writes a date in another format as written", () => {
        expect(rewritten({ "Date Added": "26.11.2026", "Release Date": "Nov 2026" })).toMatchObject({ "Date Added": "26.11.2026", "Release Date": "Nov 2026" });
    });

    it("keeps a season's range text that is only partly readable, and a season it cannot read", () => {
        const seasons = [
            { Name: "S1", Episodes: 10, Watched: "1-3, x", Skipped: [2], Note: "n" },
            { Name: "S2", Episodes: "8", Watched: "1" },
        ];
        expect(rewritten({ Seasons: seasons }, "Series/Dark").Seasons).toEqual(seasons);
    });

    it("keeps Progress and Total Episodes of a series whose seasons read as nothing", () => {
        expect(rewritten({ "Total Episodes": "many", Progress: 30 }, "Series/Dark")).toMatchObject({ Type: "Series", "Total Episodes": "many", Progress: 30 });
    });
});
