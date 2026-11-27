import { describe, expect, it } from "vitest";
import { normalizeShelfLayout } from "../../../shared/listing/shelfLayout";
import { buildShelves } from "../../../shared/listing/shelves";
import { fakeComic } from "./entryFakes";
import { COMIC_LIST_STATE, COMIC_SHELVES } from "./listConfig";

const today = "2026-11-26";

describe("COMIC_SHELVES", () => {
    it("Recently read takes Last Read, else Date Finished, and skips entries with neither", () => {
        const a = fakeComic({ id: "Comics/A", lastRead: "2026-11-20T10:00:00Z" });
        const b = fakeComic({ id: "Comics/B", dateFinished: "2026-11-25" });
        const c = fakeComic({ id: "Comics/C" });
        const ids = COMIC_SHELVES.strips.recentlyRead!([a, b, c], today).map((e) => e.id);
        expect(ids).toEqual(["Comics/B", "Comics/A"]);
    });
    it("has no By type and keeps By status and By Category exclusive", () => {
        expect(COMIC_SHELVES.registry.ids).not.toContain("byType");
        expect(COMIC_SHELVES.registry.exclusive).toEqual([["byStatus", "byCategory"]]);
    });
    it("offers the shelves in order with both groupings off, so the flat grid shows", () => {
        expect(COMIC_SHELVES.registry.ids).toEqual(["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", "byStatus", "byCategory"]);
        const layout = normalizeShelfLayout(undefined, COMIC_SHELVES.registry);
        expect(layout.filter((e) => !e.enabled).map((e) => e.id)).toEqual(["byStatus", "byCategory"]);
        const all = [fakeComic({ id: "Comics/A" })];
        const sections = buildShelves(COMIC_SHELVES, all, new Set(["Comics/A"]), layout, () => 0, today, false);
        expect(sections.map((s) => s.id)).toEqual(["favorites", "recentlyAdded", "recentlyRead", "recentlyReleased", "allTitles"]);
    });
    it("groups by status in the comic status order, unknown statuses last", () => {
        const all = ["Odd", "Dropped", "Reading"].map((status) => fakeComic({ id: status, status }));
        const buckets = COMIC_SHELVES.groupings.byStatus!(all).filter((b) => b.entries.length > 0);
        expect(buckets.map((b) => b.key)).toEqual(["Reading", "Dropped", "Odd"]);
    });
    it("leaves a released entry marked To be released off Recently released", () => {
        const strip = COMIC_SHELVES.strips.recentlyReleased!;
        const all = [fakeComic({ id: "r", releaseDate: "2026-11-01" }), fakeComic({ id: "t", status: "To be released", releaseDate: "2026-11-01" })];
        expect(strip(all, today).map((e) => e.id)).toEqual(["r"]);
    });
});

describe("COMIC_LIST_STATE", () => {
    it("keeps its own store key and starts with newest added first", () => {
        expect(COMIC_LIST_STATE.storeKey).toBe("comicsList");
        expect(COMIC_LIST_STATE.defaultSort).toEqual({ key: "dateAdded", dir: "desc", secondKey: null, secondDir: "asc" });
        expect(COMIC_LIST_STATE.registry).toBe(COMIC_SHELVES.registry);
    });
});
