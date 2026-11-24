import { describe, expect, it } from "vitest";
import { movie, series } from "./entryFakes";
import { withReleaseDate } from "./release";

const TODAY = "2026-11-24";

describe("withReleaseDate", () => {
    it("sets To be released once for a future date and never falls back", () => {
        const a = withReleaseDate(movie({ status: "Plan to watch" }), "2099-01-01", TODAY);
        expect(a.status).toBe("To be released");
        expect(withReleaseDate(a, "", TODAY).status).toBe("To be released");
    });

    it("writes the date as given", () => {
        expect(withReleaseDate(movie(), "2027-05-01", TODAY).releaseDate).toBe("2027-05-01");
        expect(withReleaseDate(movie({ releaseDate: "2027-05-01" }), "", TODAY).releaseDate).toBe("");
    });

    it("leaves the status for a past date or today", () => {
        expect(withReleaseDate(movie({ status: "Dropped", releaseDate: "2099-01-01" }), "2026-11-23", TODAY).status).toBe("Dropped");
        expect(withReleaseDate(movie({ status: "Watching" }), TODAY, TODAY).status).toBe("Watching");
        expect(withReleaseDate(movie({ status: "To be released" }), "2020-01-01", TODAY).status).toBe("To be released");
    });

    it("leaves the status for a date that is not a full date", () => {
        expect(withReleaseDate(movie({ status: "Watching" }), "2099", TODAY).status).toBe("Watching");
    });

    it("sets To be released again after the user left it", () => {
        const left = movie({ status: "Watching", releaseDate: "2099-01-01" });
        expect(withReleaseDate(left, "2099-06-01", TODAY).status).toBe("To be released");
    });

    it("leaves the seasons of a series alone", () => {
        const e = series([{ episodes: 3, watched: [1], releaseDate: "2020-01-01" }, { episodes: 2 }]);
        const next = withReleaseDate(e, "2027-05-01", TODAY);
        expect(next.seasons).toBe(e.seasons);
        expect(next).toMatchObject({ status: "To be released", releaseDate: "2027-05-01" });
    });
});
