import { describe, expect, it } from "vitest";
import type { SortChoice } from "../../../shared/listing/listOrder";
import { fakeComic } from "./entryFakes";
import { COMIC_SORT_KEYS, comicComparator } from "./listSort";
import type { ComicEntry } from "./model";

const today = "2026-11-26";
const choice = (key: string, dir: "asc" | "desc", secondKey: string | null = null, secondDir: "asc" | "desc" = "asc"): SortChoice => ({
    key,
    dir,
    secondKey,
    secondDir,
});
const order = (entries: ComicEntry[], c: SortChoice, authorOf?: (e: ComicEntry) => string[]) =>
    [...entries].sort(comicComparator(c, today, authorOf)).map((e) => e.id);

describe("COMIC_SORT_KEYS", () => {
    it("lists the eight keys with their default directions, date added first", () => {
        expect(COMIC_SORT_KEYS.map((k) => `${k.id}:${k.defaultDir}`)).toEqual([
            "dateAdded:desc",
            "title:asc",
            "author:asc",
            "rating:desc",
            "progress:desc",
            "status:asc",
            "started:asc",
            "finished:desc",
        ]);
    });
});

describe("comicComparator", () => {
    it("sorts by progress with unknown totals last", () => {
        const half = fakeComic({ id: "Comics/H", chaptersRead: 5, totalChapters: 10 });
        const unknown = fakeComic({ id: "Comics/U", chaptersRead: 50 });
        const sorted = [unknown, half].sort(comicComparator({ key: "progress", dir: "desc", secondKey: null, secondDir: "asc" }, today));
        expect(sorted.map((e) => e.id)).toEqual(["Comics/H", "Comics/U"]);
    });
    it("keeps unknown totals last ascending too, and reads volumes", () => {
        const none = fakeComic({ id: "none", totalChapters: 10 });
        const vols = fakeComic({ id: "vols", volumes: [{ name: "1", read: true, releaseDate: "" }, { name: "2", read: false, releaseDate: "" }] });
        const unknown = fakeComic({ id: "unknown", chaptersRead: 3 });
        expect(order([unknown, vols, none], choice("progress", "asc"))).toEqual(["none", "vols", "unknown"]);
        expect(order([unknown, none, vols], choice("progress", "desc"))).toEqual(["vols", "none", "unknown"]);
    });
    it("sorts by date added and title", () => {
        const list = [fakeComic({ id: "old", name: "b", dateAdded: "2026-01-01T00:00:00Z" }), fakeComic({ id: "new", name: "A", dateAdded: "2026-05-01T00:00:00Z" })];
        expect(order(list, choice("dateAdded", "desc"))).toEqual(["new", "old"]);
        expect(order(list, choice("title", "asc"))).toEqual(["new", "old"]);
        expect(order(list, choice("title", "desc"))).toEqual(["old", "new"]);
    });
    it("sorts by author from the given function, entries without one last", () => {
        const list = [fakeComic({ id: "none" }), fakeComic({ id: "oda", author: ["Oda"] }), fakeComic({ id: "chu" })];
        const authorOf = (e: ComicEntry) => (e.id === "chu" ? ["chugong"] : e.author);
        expect(order(list, choice("author", "asc"), authorOf)).toEqual(["chu", "oda", "none"]);
        expect(order(list, choice("author", "desc"), authorOf)).toEqual(["oda", "chu", "none"]);
        expect(order(list, choice("author", "asc"))).toEqual(["oda", "none", "chu"]);
    });
    it("sorts rating, start and finish with unset last in both directions", () => {
        const list = [
            fakeComic({ id: "none" }),
            fakeComic({ id: "early", rating: 2, dateStarted: "2025-01-01", dateFinished: "2025-02-01" }),
            fakeComic({ id: "late", rating: 4, dateStarted: "2026-01-01", dateFinished: "2026-02-01" }),
        ];
        for (const key of ["rating", "started", "finished"]) {
            expect(order(list, choice(key, "asc"))).toEqual(["early", "late", "none"]);
            expect(order(list, choice(key, "desc"))).toEqual(["late", "early", "none"]);
        }
    });
    it("sorts status in the comic order, unknown last", () => {
        const list = ["Dropped", "Weird", "Completed", "Reading"].map((status) => fakeComic({ id: status, status }));
        expect(order(list, choice("status", "asc"))).toEqual(["Reading", "Completed", "Dropped", "Weird"]);
    });
    it("uses the second key only on a tie and ignores an unknown key", () => {
        const list = [fakeComic({ id: "b4", name: "B", rating: 4 }), fakeComic({ id: "a2", name: "A", rating: 2 }), fakeComic({ id: "a4", name: "A", rating: 4 })];
        expect(order(list, choice("title", "asc", "rating", "desc"))).toEqual(["a4", "a2", "b4"]);
        expect(order(list, choice("bogus", "asc", "bogus"))).toEqual(["b4", "a2", "a4"]);
    });
});
