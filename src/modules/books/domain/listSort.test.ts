import { describe, expect, it } from "vitest";
import type { SortChoice } from "../../../shared/listing/listOrder";
import { fakeBook } from "./entryFakes";
import { BOOK_SORT_KEYS, bookComparator } from "./listSort";
import type { BookEntry } from "./model";

const today = "2026-11-26";
const choice = (key: string, dir: "asc" | "desc", secondKey: string | null = null, secondDir: "asc" | "desc" = "asc"): SortChoice => ({
    key,
    dir,
    secondKey,
    secondDir,
});
const order = (entries: BookEntry[], c: SortChoice, authorOf?: (e: BookEntry) => string[]) =>
    [...entries].sort(bookComparator(c, today, authorOf)).map((e) => e.id);

describe("BOOK_SORT_KEYS", () => {
    it("lists the eight keys with their default directions, date added first", () => {
        expect(BOOK_SORT_KEYS.map((k) => `${k.id}:${k.defaultDir}`)).toEqual([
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

describe("bookComparator", () => {
    it("sorts by progress with unknown totals last", () => {
        const half = fakeBook({ id: "Books/H", pagesRead: 150, totalPages: 300 });
        const unknown = fakeBook({ id: "Books/U", pagesRead: 500 });
        const sorted = [unknown, half].sort(bookComparator({ key: "progress", dir: "desc", secondKey: null, secondDir: "asc" }, today));
        expect(sorted.map((e) => e.id)).toEqual(["Books/H", "Books/U"]);
    });
    it("keeps unknown totals last ascending too, and reads percent over total", () => {
        const none = fakeBook({ id: "none", totalPages: 300 });
        const full = fakeBook({ id: "full", pagesRead: 300, totalPages: 300 });
        const part = fakeBook({ id: "part", pagesRead: 30, totalPages: 300 });
        const unknown = fakeBook({ id: "unknown", pagesRead: 3 });
        expect(order([unknown, full, none, part], choice("progress", "asc"))).toEqual(["none", "part", "full", "unknown"]);
        expect(order([unknown, none, part, full], choice("progress", "desc"))).toEqual(["full", "part", "none", "unknown"]);
    });
    it("sorts by date added and title", () => {
        const list = [fakeBook({ id: "old", name: "b", dateAdded: "2026-01-01T00:00:00Z" }), fakeBook({ id: "new", name: "A", dateAdded: "2026-05-01T00:00:00Z" })];
        expect(order(list, choice("dateAdded", "desc"))).toEqual(["new", "old"]);
        expect(order(list, choice("title", "asc"))).toEqual(["new", "old"]);
        expect(order(list, choice("title", "desc"))).toEqual(["old", "new"]);
    });
    it("sorts by author from the given function, entries without one last", () => {
        const list = [fakeBook({ id: "none" }), fakeBook({ id: "oda", author: ["Oda"] }), fakeBook({ id: "herb" })];
        const authorOf = (e: BookEntry) => (e.id === "herb" ? ["Herbert"] : e.author);
        expect(order(list, choice("author", "asc"), authorOf)).toEqual(["herb", "oda", "none"]);
        expect(order(list, choice("author", "desc"), authorOf)).toEqual(["oda", "herb", "none"]);
        expect(order(list, choice("author", "asc"))).toEqual(["oda", "none", "herb"]);
    });
    it("sorts rating, start and finish with unset last in both directions", () => {
        const list = [
            fakeBook({ id: "none" }),
            fakeBook({ id: "early", rating: 2, dateStarted: "2025-01-01", dateFinished: "2025-02-01" }),
            fakeBook({ id: "late", rating: 4, dateStarted: "2026-01-01", dateFinished: "2026-02-01" }),
        ];
        for (const key of ["rating", "started", "finished"]) {
            expect(order(list, choice(key, "asc"))).toEqual(["early", "late", "none"]);
            expect(order(list, choice(key, "desc"))).toEqual(["late", "early", "none"]);
        }
    });
    it("sorts status in the book order, unknown last", () => {
        const list = ["Dropped", "Weird", "Completed", "Reading"].map((status) => fakeBook({ id: status, status }));
        expect(order(list, choice("status", "asc"))).toEqual(["Reading", "Completed", "Dropped", "Weird"]);
    });
    it("uses the second key only on a tie and ignores an unknown key", () => {
        const list = [fakeBook({ id: "b4", name: "B", rating: 4 }), fakeBook({ id: "a2", name: "A", rating: 2 }), fakeBook({ id: "a4", name: "A", rating: 4 })];
        expect(order(list, choice("title", "asc", "rating", "desc"))).toEqual(["a4", "a2", "b4"]);
        expect(order(list, choice("bogus", "asc", "bogus"))).toEqual(["b4", "a2", "a4"]);
    });
});
