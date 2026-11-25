import { describe, expect, it } from "vitest";
import { emptySourceData } from "./sourceData";

describe("emptySourceData", () => {
    it("holds nothing and marks the collection as never checked", () => {
        expect(emptySourceData()).toEqual({ director: [], cast: [], studio: [], trailer: "", ratings: [], ratingsAt: 0, collectionId: null });
    });

    it("hands out a fresh object each time", () => {
        const a = emptySourceData();
        a.cast.push("x");
        expect(emptySourceData().cast).toEqual([]);
    });
});
