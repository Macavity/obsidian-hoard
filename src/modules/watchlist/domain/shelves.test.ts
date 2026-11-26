import { describe, expect, it } from "vitest";
import { normalizeShelfLayout, type ShelfLayoutEntry } from "../../../shared/listing/shelfLayout";
import { movie } from "./entryFakes";
import type { WatchEntry } from "./model";
import { buildShelves, type ShelfSection as Section } from "../../../shared/listing/shelves";
import { SHELF_REGISTRY, WATCH_SHELVES } from "./shelves";

type ShelfSection = Section<WatchEntry>;

const today = "2026-11-26";
const fake = (fields: Partial<WatchEntry>) => movie({ name: fields.id ?? "", ...fields });
const range = (n: number) => [...Array(n).keys()];
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString();
const bySort = (a: WatchEntry, b: WatchEntry) => a.name.localeCompare(b.name);
const idsOf = (list: readonly WatchEntry[]) => new Set(list.map((e) => e.id));
const ids = (sections: ShelfSection[]) => sections.map((s) => s.id);

/** The registry layout with some shelves switched by id. */
function layoutWith(on: Record<string, boolean>): ShelfLayoutEntry[] {
    return SHELF_REGISTRY.ids.map((id) => ({ id, enabled: on[id] ?? !SHELF_REGISTRY.defaultOff.includes(id) }));
}

/** Only `id` on. */
const only = (id: string): ShelfLayoutEntry[] => SHELF_REGISTRY.ids.map((other) => ({ id: other, enabled: other === id }));

function section(id: string, all: WatchEntry[], visible = idsOf(all), narrowed = false): ShelfSection | undefined {
    return buildShelves(WATCH_SHELVES, all, visible, only(id), bySort, today, narrowed).find((s) => s.id === id);
}

function strip(id: string, all: WatchEntry[], visible = idsOf(all)): WatchEntry[] {
    const s = section(id, all, visible);
    return s?.kind === "strip" ? s.entries : [];
}

function buckets(id: string, all: WatchEntry[], visible = idsOf(all)): { key: string; entries: WatchEntry[] }[] {
    const s = section(id, all, visible);
    return s?.kind === "buckets" ? s.buckets : [];
}

describe("SHELF_REGISTRY", () => {
    it("orders the shelves, switches the status and category groupings off and makes the groupings exclusive", () => {
        expect(SHELF_REGISTRY.ids).toEqual(["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", "byType", "byStatus", "byCategory"]);
        expect(SHELF_REGISTRY.defaultOff).toEqual(["byStatus", "byCategory"]);
        expect(SHELF_REGISTRY.exclusive).toEqual([["byType", "byStatus", "byCategory"]]);
        expect(normalizeShelfLayout(undefined, SHELF_REGISTRY).filter((e) => e.enabled).map((e) => e.id)).toEqual([
            "favorites",
            "recentlyAdded",
            "recentlyWatched",
            "recentlyReleased",
            "byType",
        ]);
    });
});

describe("strips", () => {
    it("lists favourites newest first, unstamped last, without a cap", () => {
        const all = [
            ...range(12).map((i) => fake({ id: `f${i}`, favorite: true, dateFavorited: iso(i) })),
            fake({ id: "nostamp", favorite: true }),
            fake({ id: "nofav", dateFavorited: iso(30) }),
        ];
        const s = strip("favorites", all).map((e) => e.id);
        expect(s).toHaveLength(13);
        expect(s.slice(0, 2)).toEqual(["f11", "f10"]);
        expect(s.at(-1)).toBe("nostamp");
    });
    it("takes the ten newest overall, then narrows", () => {
        const all = range(12).map((i) => fake({ id: `e${i}`, dateAdded: iso(i) }));
        expect(strip("recentlyAdded", all, new Set(["e0", "e11"])).map((e) => e.id)).toEqual(["e11"]);
        expect(strip("recentlyAdded", all)).toHaveLength(10);
    });
    it("fills recently watched from last watched, falling back to date finished", () => {
        const s = strip("recentlyWatched", [
            fake({ id: "a", lastWatched: "2026-03-02T00:00:00.000Z" }),
            fake({ id: "b", dateFinished: "2026-03-05" }),
            fake({ id: "c" }),
        ]);
        expect(s.map((e) => e.id)).toEqual(["b", "a"]);
    });
    it("fills recently released with past releases only, newest first", () => {
        const s = strip("recentlyReleased", [
            fake({ id: "old", releaseDate: "2020-01-01" }),
            fake({ id: "today", releaseDate: today }),
            fake({ id: "future", releaseDate: "2027-01-01" }),
            fake({ id: "tbr", status: "To be released", releaseDate: "2026-01-01" }),
            fake({ id: "broken", releaseDate: "2026" }),
            fake({ id: "none" }),
        ]);
        expect(s.map((e) => e.id)).toEqual(["today", "old"]);
    });
});

describe("strips with equal dates", () => {
    const stamps: Record<string, Partial<WatchEntry>> = {
        favorites: { favorite: true, dateFavorited: "2026-02-01" },
        recentlyAdded: { dateAdded: "2026-02-01" },
        recentlyWatched: { lastWatched: "2026-02-01T00:00:00.000Z" },
        recentlyReleased: { releaseDate: "2026-02-01" },
    };
    it.each(Object.keys(stamps))("orders %s by title ignoring case, then id, whatever the input order", (id) => {
        const entries = [
            movie({ id: "Series/b", name: "beta", ...stamps[id] }),
            movie({ id: "Movie/b", name: "Beta", ...stamps[id] }),
            movie({ id: "Movie/a", name: "Alpha", ...stamps[id] }),
        ];
        const expected = ["Movie/a", "Movie/b", "Series/b"];
        expect(strip(id, entries).map((e) => e.id)).toEqual(expected);
        expect(strip(id, [...entries].reverse()).map((e) => e.id)).toEqual(expected);
    });
    it("applies the cap of ten after the tie-break", () => {
        const entries = range(12).map((i) => movie({ id: `e${i}`, name: `t${String(i).padStart(2, "0")}`, dateAdded: "2026-02-01" }));
        const expected = range(10).map((i) => `e${i}`);
        expect(strip("recentlyAdded", entries).map((e) => e.id)).toEqual(expected);
        expect(strip("recentlyAdded", [...entries].reverse()).map((e) => e.id)).toEqual(expected);
    });
});

describe("buckets", () => {
    it("puts an entry with two categories into both buckets, none last", () => {
        expect(buckets("byCategory", [fake({ id: "a", category: ["Zeta", "alpha"] }), fake({ id: "b" })]).map((b) => [b.key, b.entries.length])).toEqual([
            ["alpha", 1],
            ["Zeta", 1],
            ["", 1],
        ]);
    });
    it("groups by type in type order, skipping empty types, sorted inside", () => {
        const all = [fake({ id: "z", type: "Anime" }), fake({ id: "b", type: "Movie" }), fake({ id: "a", type: "Movie" })];
        expect(buckets("byType", all).map((b) => [b.key, b.entries.map((e) => e.id)])).toEqual([
            ["Movie", ["a", "b"]],
            ["Anime", ["z"]],
        ]);
    });
    it("groups by status in the fixed order, unknown statuses at the end", () => {
        const all = ["Weird", "Dropped", "Watching", "Odd"].map((status) => fake({ id: status, status }));
        expect(buckets("byStatus", all).map((b) => b.key)).toEqual(["Watching", "Dropped", "Odd", "Weird"]);
    });
    it("fills buckets with visible entries only", () => {
        const all = [fake({ id: "a", type: "Movie" }), fake({ id: "b", type: "Series" })];
        expect(buckets("byType", all, new Set(["b"])).map((b) => b.key)).toEqual(["Series"]);
    });
});

describe("buildShelves", () => {
    const all = [fake({ id: "a", favorite: true, dateAdded: iso(1) }), fake({ id: "b", dateAdded: iso(2) })];
    const everyId = idsOf(all);

    it("renders one flat grid where the first grouping shelf stands when all three are off", () => {
        const sections = buildShelves(WATCH_SHELVES, all, everyId, layoutWith({ byType: false }), bySort, today, false);
        expect(ids(sections)).toEqual(["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", "allTitles"]);
        const grid = sections.at(-1);
        expect(grid?.kind === "grid" && grid.headed).toBe(true);
        expect(grid?.kind === "grid" && grid.entries.map((e) => e.id)).toEqual(["a", "b"]);
    });
    it("places the flat grid at the first grouping's position in the layout", () => {
        const layout = [{ id: "byStatus", enabled: false }, ...layoutWith({ byType: false }).filter((e) => e.id !== "byStatus")];
        expect(ids(buildShelves(WATCH_SHELVES, all, everyId, layout, bySort, today, false))[0]).toBe("allTitles");
    });
    it("heads the flat grid only when another section is rendered", () => {
        const sections = buildShelves(WATCH_SHELVES, all, everyId, SHELF_REGISTRY.ids.map((id) => ({ id, enabled: false })), bySort, today, false);
        expect(sections).toEqual([{ id: "allTitles", kind: "grid", entries: all, headed: false }]);
        const narrowed = buildShelves(WATCH_SHELVES, all, new Set(["b"]), only("favorites"), bySort, today, true);
        expect(narrowed).toEqual([{ id: "allTitles", kind: "grid", entries: [all[1]], headed: false }]);
    });
    it("lets the first enabled grouping win", () => {
        const layout = layoutWith({}).map((e) => ({ ...e, enabled: e.id === "byStatus" || e.id === "byCategory" }));
        expect(ids(buildShelves(WATCH_SHELVES, all, everyId, layout, bySort, today, false))).toEqual(["byStatus"]);
    });
    it("drops empty shelves while narrowed, keeps them otherwise", () => {
        const plain = [fake({ id: "x", dateAdded: iso(1) })];
        const layout = layoutWith({}).map((e) => ({ ...e, enabled: e.id === "favorites" || e.id === "recentlyAdded" }));
        const kept = buildShelves(WATCH_SHELVES, plain, idsOf(plain), layout, bySort, today, false);
        expect(kept.find((s) => s.id === "favorites")).toEqual({ id: "favorites", kind: "strip", entries: [] });
        const narrowed = buildShelves(WATCH_SHELVES, plain, idsOf(plain), layout, bySort, today, true);
        expect(ids(narrowed)).toEqual(["recentlyAdded", "allTitles"]);
        expect(ids(buildShelves(WATCH_SHELVES, plain, new Set(), layout, bySort, today, true))).toEqual([]);
        const empty = buildShelves(WATCH_SHELVES, plain, new Set(), layoutWith({}), bySort, today, false);
        expect(empty.find((s) => s.id === "byType")).toEqual({ id: "byType", kind: "buckets", buckets: [] });
    });
});
