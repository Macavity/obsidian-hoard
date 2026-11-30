import { describe, expect, it } from "vitest";
import { fakeEntry, type FakeEntry } from "../../../test/helpers/fakeEntry";
import type { SortChoice } from "./listOrder";
import { READING_SORT_KEYS, readingComparator, type ReadingProgress } from "./readingOrder";

type Item = FakeEntry & { author: string[]; read: number; total: number };
const item = (part: Partial<Item>): Item => ({ ...fakeEntry(), author: [], read: 0, total: 0, ...part });

const PROGRESS: ReadingProgress<Item> = {
    unknown: (e) => e.total === 0,
    percent: (e) => (e.total === 0 ? 0 : (e.read / e.total) * 100),
};
const STATUSES = ["Reading", "Completed"];
const choice = (key: string, dir: "asc" | "desc", secondKey: string | null = null): SortChoice => ({ key, dir, secondKey, secondDir: "asc" });
const order = (items: Item[], c: SortChoice, authorOf: (e: Item) => readonly string[] = (e) => e.author) =>
    [...items].sort(readingComparator(STATUSES, PROGRESS, c, "2026-11-29", authorOf)).map((e) => e.id);

describe("READING_SORT_KEYS", () => {
    it("starts with date added, newest first", () => {
        expect(READING_SORT_KEYS[0]).toEqual({ id: "dateAdded", defaultDir: "desc" });
        expect(READING_SORT_KEYS).toHaveLength(8);
    });
});

describe("readingComparator", () => {
    it("puts an unknown total last in both directions", () => {
        const list = [item({ id: "u" }), item({ id: "half", read: 1, total: 2 }), item({ id: "none", total: 2 })];
        expect(order(list, choice("progress", "asc"))).toEqual(["none", "half", "u"]);
        expect(order(list, choice("progress", "desc"))).toEqual(["half", "none", "u"]);
    });
    it("sorts by the authors shown, entries without one last", () => {
        const list = [item({ id: "none" }), item({ id: "b", author: ["B"] }), item({ id: "a", author: ["A"] })];
        expect(order(list, choice("author", "asc"))).toEqual(["a", "b", "none"]);
        expect(order(list, choice("author", "desc"))).toEqual(["b", "a", "none"]);
        expect(order(list, choice("author", "asc"), (e) => (e.id === "none" ? ["0"] : e.author))).toEqual(["none", "a", "b"]);
    });
    it("sorts by the given status order, an unknown status last", () => {
        const list = [item({ id: "x", status: "Odd" }), item({ id: "c", status: "Completed" }), item({ id: "r", status: "Reading" })];
        expect(order(list, choice("status", "asc"))).toEqual(["r", "c", "x"]);
    });
    it("breaks ties with the second key and ignores an unknown key", () => {
        const list = [item({ id: "b", name: "B", rating: 5 }), item({ id: "a", name: "A", rating: 5 })];
        expect(order(list, choice("rating", "desc", "title"))).toEqual(["a", "b"]);
        expect(order(list, choice("nope", "asc"))).toEqual(["b", "a"]);
    });
});
