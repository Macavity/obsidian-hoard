import { describe, expect, it } from "vitest";
import type { ApiCheckResult } from "../../../shared/api/lookup";
import { fakeBook } from "./entryFakes";
import { bookGaps, type BookGapField } from "./gaps";

const book = (part: object = {}) => fakeBook({ id: "Books/B", openLibraryId: "OL1W", cover: "c.jpg", totalPages: 0, ...part });
const checks = (map: Partial<Record<BookGapField, ApiCheckResult>>, onKey = "openlibrary:OL1W") => ({
    lastResult: (k: string, f: BookGapField) => (k === onKey ? map[f] : undefined),
});

describe("bookGaps", () => {
    it("finds a never-asked unknown page total as fillable", () => {
        expect(bookGaps(book(), checks({}))).toEqual([{ id: "Books/B", gap: "totals", category: "fillable", reason: { kind: "never" } }]);
    });

    it("retries after a transient failure", () => {
        expect(bookGaps(book(), checks({ totals: "transient" }))[0]?.reason).toEqual({ kind: "retry" });
    });

    it("leaves a notfound book with a work id to the hand", () => {
        expect(bookGaps(book(), checks({ totals: "notfound" }))[0]).toMatchObject({ category: "elsewhere", reason: { kind: "manual" } });
    });

    it("sends a notfound book known only by its ISBN to Open Library for a work id, by the ISBN's check", () => {
        const e = book({ openLibraryId: "", isbn: "9780000000001" });
        expect(bookGaps(e, checks({ totals: "notfound" }, "isbn:9780000000001"))[0]).toMatchObject({ category: "elsewhere", reason: { kind: "id", source: "openlibrary" } });
    });

    it("finds a missing cover through the cover check", () => {
        expect(bookGaps(book({ cover: "", totalPages: 300 }), checks({ cover: "transient" }))).toEqual([{ id: "Books/B", gap: "cover", category: "fillable", reason: { kind: "retry" } }]);
    });

    it("finds nothing for a book with cover and page total", () => {
        expect(bookGaps(book({ totalPages: 300 }), checks({}))).toEqual([]);
    });

    it("finds nothing without a work id or an ISBN", () => {
        expect(bookGaps(book({ openLibraryId: "", cover: "" }), checks({}))).toEqual([]);
    });
});

describe("bookGaps with a lock", () => {
    it("misses no page total the user keeps unknown", () => {
        expect(bookGaps(book({ totalsLocked: true }), checks({}))).toEqual([]);
    });
});
