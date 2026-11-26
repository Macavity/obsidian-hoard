import { describe, expect, it } from "vitest";
import { hitIdOf, idsOfHitId } from "./hitId";

describe("hit ids", () => {
    it("carries the source ids of a hit and reads them back", () => {
        const ids = { imdbId: "tt0133093", tmdbId: 603, malId: 0 };
        expect(idsOfHitId(hitIdOf(ids))).toEqual(ids);
        expect(idsOfHitId(hitIdOf({ imdbId: "", tmdbId: 0, malId: 52991 }))).toEqual({ imdbId: "", tmdbId: 0, malId: 52991 });
    });

    it("reads no ids from text it did not write", () => {
        expect(idsOfHitId("whatever")).toEqual({ imdbId: "", tmdbId: 0, malId: 0 });
        expect(idsOfHitId("tt1|x|-3")).toEqual({ imdbId: "tt1", tmdbId: 0, malId: 0 });
    });
});
