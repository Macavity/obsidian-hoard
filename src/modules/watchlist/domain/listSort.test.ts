import { describe, expect, it } from "vitest";
import type { SortChoice } from "../../../design-system/SortPopover";
import { movie, series } from "./entryFakes";
import { entryComparator, SORT_KEYS, withTitleTie } from "./listSort";
import type { WatchEntry } from "./model";

const ctx = { priorities: ["High", "Medium", "Low"], today: "2026-11-26" };
const choice = (key: string, dir: "asc" | "desc", secondKey: string | null = null, secondDir: "asc" | "desc" = "asc"): SortChoice => ({
    key,
    dir,
    secondKey,
    secondDir,
});
const order = (entries: WatchEntry[], c: SortChoice) => [...entries].sort(entryComparator(c, ctx)).map((e) => e.id);

describe("SORT_KEYS", () => {
    it("lists the ten keys with their default directions", () => {
        expect(SORT_KEYS.map((k) => `${k.id}:${k.defaultDir}`)).toEqual([
            "title:asc",
            "dateAdded:desc",
            "progress:desc",
            "rating:desc",
            "priority:asc",
            "started:asc",
            "status:asc",
            "dateWatched:desc",
            "timeLeft:desc",
            "timeWatched:desc",
        ]);
    });
});

describe("entryComparator", () => {
    it("sorts unrated last in both directions and priority by the settings order", () => {
        const rated = [movie({ id: "none" }), movie({ id: "two", rating: 2 }), movie({ id: "four", rating: 4 })];
        expect(order(rated, choice("rating", "desc"))).toEqual(["four", "two", "none"]);
        expect(order(rated, choice("rating", "asc"))).toEqual(["two", "four", "none"]);

        const prio = [
            movie({ id: "none" }),
            movie({ id: "low", priority: "Low" }),
            movie({ id: "odd", priority: "Someday" }),
            movie({ id: "high", priority: "High" }),
        ];
        expect(order(prio, choice("priority", "asc"))).toEqual(["high", "low", "none", "odd"]);
        expect(order(prio, choice("priority", "desc"))).toEqual(["high", "low", "none", "odd"]);
    });
    it("sorts by title, ascending and descending", () => {
        const list = [movie({ id: "b", name: "Brazil" }), movie({ id: "a", name: "alien" })];
        expect(order(list, choice("title", "asc"))).toEqual(["a", "b"]);
        expect(order(list, choice("title", "desc"))).toEqual(["b", "a"]);
    });
    it("sorts by date added", () => {
        const list = [movie({ id: "old", dateAdded: "2026-01-01T00:00:00.000Z" }), movie({ id: "new", dateAdded: "2026-05-01T00:00:00.000Z" })];
        expect(order(list, choice("dateAdded", "desc"))).toEqual(["new", "old"]);
        expect(order(list, choice("dateAdded", "asc"))).toEqual(["old", "new"]);
    });
    it("sorts by progress, time left and time watched", () => {
        const half = series([{ episodes: 4, watched: [1, 2] }], { id: "half", runtime: 30 });
        const none = series([{ episodes: 4 }], { id: "none", runtime: 30 });
        const done = movie({ id: "done", status: "Completed", runtime: 100 });
        expect(order([none, half, done], choice("progress", "desc"))).toEqual(["done", "half", "none"]);
        expect(order([none, half, done], choice("timeLeft", "desc"))).toEqual(["none", "half", "done"]);
        expect(order([none, half, done], choice("timeWatched", "desc"))).toEqual(["done", "half", "none"]);
        expect(order([none, half, done], choice("timeWatched", "asc"))).toEqual(["none", "half", "done"]);
    });
    it("puts entries without a start or finish date last in both directions", () => {
        const list = [movie({ id: "none" }), movie({ id: "late", dateStarted: "2026-02-01", dateFinished: "2026-02-03" }), movie({ id: "early", dateStarted: "2025-01-01", dateFinished: "2025-01-02" })];
        expect(order(list, choice("started", "asc"))).toEqual(["early", "late", "none"]);
        expect(order(list, choice("started", "desc"))).toEqual(["late", "early", "none"]);
        expect(order(list, choice("dateWatched", "desc"))).toEqual(["late", "early", "none"]);
        expect(order(list, choice("dateWatched", "asc"))).toEqual(["early", "late", "none"]);
    });
    it("sorts status in the fixed order, unknown statuses last", () => {
        const list = ["Dropped", "Weird", "Completed", "Watching", "To be released", "Plan to watch"].map((status) => movie({ id: status, status }));
        expect(order(list, choice("status", "asc"))).toEqual(["Watching", "Plan to watch", "Completed", "To be released", "Dropped", "Weird"]);
        expect(order(list, choice("status", "desc"))).toEqual(["Dropped", "To be released", "Completed", "Plan to watch", "Watching", "Weird"]);
    });
    it("uses the second criterion only on a tie", () => {
        const list = [movie({ id: "b4", name: "B", rating: 4 }), movie({ id: "a2", name: "A", rating: 2 }), movie({ id: "a4", name: "A", rating: 4 })];
        expect(order(list, choice("title", "asc", "rating", "desc"))).toEqual(["a4", "a2", "b4"]);
        expect(order(list, choice("rating", "desc", "title", "desc"))).toEqual(["b4", "a4", "a2"]);
    });
    it("treats an unknown key as no order", () => {
        const list = [movie({ id: "x", name: "Z" }), movie({ id: "y", name: "A" })];
        expect(order(list, choice("bogus", "asc", "bogus"))).toEqual(["x", "y"]);
    });
});

describe("withTitleTie", () => {
    const entry = (id: string, dateAdded: string): WatchEntry => movie({ id, name: id.slice(id.indexOf("/") + 1), dateAdded });

    it("keeps newest first, undated last, and orders ties by title (watchlist-tab R2)", () => {
        const list = [entry("Series/Zulu", ""), entry("Series/alpha", ""), entry("Movie/Old", "2026-09-20T00:00:00Z"), entry("Movie/New", "2026-10-05T00:00:00Z"), entry("Movie/Broken", "not a date")];
        const sorted = [...list].sort(withTitleTie(entryComparator(choice("dateAdded", "desc"), ctx)));
        expect(sorted.map((e) => e.name)).toEqual(["New", "Old", "alpha", "Broken", "Zulu"]);
    });

    it("breaks a tie of equal titles by the id", () => {
        const list = [movie({ id: "Series/Dark", name: "Dark" }), movie({ id: "Movie/Dark", name: "dark" })];
        expect([...list].sort(withTitleTie(() => 0)).map((e) => e.id)).toEqual(["Movie/Dark", "Series/Dark"]);
    });
});
