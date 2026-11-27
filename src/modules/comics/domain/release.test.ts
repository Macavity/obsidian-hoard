import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { withReleaseDate } from "./release";

const TODAY = "2026-11-26";

describe("withReleaseDate", () => {
    it("sets To be released once for a future date and leaves a past one alone", () => {
        expect(withReleaseDate(fakeComic({ status: "Plan to read" }), "2027-01-01", TODAY).status).toBe("To be released");
        expect(withReleaseDate(fakeComic({ status: "To be released" }), "2020-01-01", TODAY).status).toBe("To be released");
    });

    it("writes the date as given and keeps the status for a past or cleared date", () => {
        const e = withReleaseDate(fakeComic({ status: "Reading", releaseDate: "2027-01-01" }), "", TODAY);
        expect(e).toMatchObject({ status: "Reading", releaseDate: "" });
        expect(withReleaseDate(fakeComic({ status: "Reading" }), "2020-01-01", TODAY).status).toBe("Reading");
    });
});
