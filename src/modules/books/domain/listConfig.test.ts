import { describe, expect, it } from "vitest";
import { normalizeShelfLayout } from "../../../shared/listing/shelfLayout";
import { buildShelves } from "../../../shared/listing/shelves";
import { fakeBook } from "./entryFakes";
import { BOOK_LIST_STATE, BOOK_SHELVES } from "./listConfig";

const today = "2026-11-26";

describe("BOOK_SHELVES", () => {
    it("Recently read takes Last Read, else Date Finished, and skips entries with neither", () => {
        const a = fakeBook({ id: "Books/A", lastRead: "2026-11-20T10:00:00Z" });
        const b = fakeBook({ id: "Books/B", dateFinished: "2026-11-25" });
        const c = fakeBook({ id: "Books/C" });
        const ids = BOOK_SHELVES.strips.recentlyRead!([a, b, c], today).map((e) => e.id);
        expect(ids).toEqual(["Books/B", "Books/A"]);
    });
    it("has no By type and keeps By status and By Category exclusive", () => {
        expect(BOOK_SHELVES.registry.ids).not.toContain("byType");
        expect(BOOK_SHELVES.registry.exclusive).toEqual([["byStatus", "byCategory"]]);
    });
    it("offers the shelves in order with both groupings off, so the flat grid shows", () => {
        expect(BOOK_SHELVES.registry.ids).toEqual(["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", "byStatus", "byCategory"]);
        const layout = normalizeShelfLayout(undefined, BOOK_SHELVES.registry);
        expect(layout.filter((e) => !e.enabled).map((e) => e.id)).toEqual(["byStatus", "byCategory"]);
        const all = [fakeBook({ id: "Books/A" })];
        const sections = buildShelves(BOOK_SHELVES, all, new Set(["Books/A"]), layout, () => 0, today, false);
        expect(sections.map((s) => s.id)).toEqual(["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", "allTitles"]);
    });
    it("groups by status in the book status order, unknown statuses last", () => {
        const all = ["Odd", "Dropped", "Reading"].map((status) => fakeBook({ id: status, status }));
        const buckets = BOOK_SHELVES.groupings.byStatus!(all).filter((b) => b.entries.length > 0);
        expect(buckets.map((b) => b.key)).toEqual(["Reading", "Dropped", "Odd"]);
    });
    it("leaves a released entry marked To be released off Recently released", () => {
        const strip = BOOK_SHELVES.strips.recentlyReleased!;
        const all = [fakeBook({ id: "r", releaseDate: "2026-11-01" }), fakeBook({ id: "t", status: "To be released", releaseDate: "2026-11-01" })];
        expect(strip(all, today).map((e) => e.id)).toEqual(["r"]);
    });
});

describe("BOOK_LIST_STATE", () => {
    it("keeps its own store key and starts with newest added first", () => {
        expect(BOOK_LIST_STATE.storeKey).toBe("booksList");
        expect(BOOK_LIST_STATE.defaultSort).toEqual({ key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" });
        expect(BOOK_LIST_STATE.registry).toBe(BOOK_SHELVES.registry);
    });
});
