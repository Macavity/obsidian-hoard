import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { NO_FILTERS, visibleEntries } from "./listFilter";
import { ratingOptions } from "./ratingOptions";

const today = "2026-11-26";

describe("ratingOptions", () => {
    it("offers whole stars and only the half steps that are given", () => {
        expect(ratingOptions([fakeEntry({ rating: 4.5 }), fakeEntry({ rating: 0.5 }), fakeEntry({ rating: 3 }), fakeEntry({ rating: 2.3 })])).toEqual([
            "½★",
            "1★",
            "2★",
            "3★",
            "4★",
            "4½★",
            "5★",
        ]);
        expect(ratingOptions([])).toEqual(["1★", "2★", "3★", "4★", "5★"]);
    });
    it("labels match what the filter excludes", () => {
        const half = fakeEntry({ id: "h", rating: 0.5 });
        expect(visibleEntries([half], { ...NO_FILTERS, ratingExclude: ["½★"] }, null, today)).toEqual([]);
    });
});
