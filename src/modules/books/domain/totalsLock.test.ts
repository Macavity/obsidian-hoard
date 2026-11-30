import { describe, expect, it } from "vitest";
import { fakeBook } from "./entryFakes";
import { draftDeviates, editLowersTotal } from "./totalsLock";

describe("draftDeviates", () => {
    it("is false without an answer or when the draft keeps the source's total or goes above it", () => {
        expect(draftDeviates({ totalPages: 0 }, null)).toBe(false);
        expect(draftDeviates({ totalPages: 400 }, { pages: 400 })).toBe(false);
        expect(draftDeviates({ totalPages: 420 }, { pages: 400 })).toBe(false);
    });

    it("is true for a lower page total", () => {
        expect(draftDeviates({ totalPages: 300 }, { pages: 400 })).toBe(true);
        expect(draftDeviates({ totalPages: 0 }, { pages: 400 })).toBe(true);
    });
});

describe("editLowersTotal", () => {
    it("is true only for a lower page total", () => {
        expect(editLowersTotal(fakeBook({ totalPages: 500 }), { totalPages: 400 })).toBe(true);
        expect(editLowersTotal(fakeBook({ totalPages: 500 }), { totalPages: 600 })).toBe(false);
        expect(editLowersTotal(fakeBook({ totalPages: 0 }), { totalPages: 0 })).toBe(false);
    });
});
