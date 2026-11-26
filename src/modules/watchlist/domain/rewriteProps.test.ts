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

    it("keeps Progress and Total Episodes of a series whose seasons read as nothing", () => {
        expect(rewritten({ "Total Episodes": "many", Progress: 30 }, "Series/Dark")).toMatchObject({ Type: "Series", "Total Episodes": "many", Progress: 30 });
    });
});
