import { describe, expect, it } from "vitest";
import {
    moveShelf,
    normalizeShelfLayout,
    toggleShelf,
    type ShelfLayoutEntry,
    type ShelfRegistry,
} from "./shelfLayout";

const reg: ShelfRegistry = {
    ids: ["fav", "added", "byType", "byStatus", "byCategory"],
    defaultOff: ["byStatus", "byCategory"],
    exclusive: [["byType", "byStatus", "byCategory"]],
};

/** `id` for an enabled shelf, `-id` for a disabled one. */
const brief = (layout: readonly ShelfLayoutEntry[]): string[] =>
    layout.map((e) => (e.enabled ? e.id : `-${e.id}`));

describe("normalizeShelfLayout", () => {
    it("builds the default from nothing", () => {
        expect(normalizeShelfLayout(undefined, reg).filter((s) => s.enabled).map((s) => s.id)).toEqual(["fav", "added", "byType"]);
        expect(brief(normalizeShelfLayout(undefined, reg))).toEqual(["fav", "added", "byType", "-byStatus", "-byCategory"]);
    });

    it("treats null, text and an empty list as nothing stored", () => {
        const expected = brief(normalizeShelfLayout(undefined, reg));
        expect(brief(normalizeShelfLayout(null, reg))).toEqual(expected);
        expect(brief(normalizeShelfLayout("abc", reg))).toEqual(expected);
        expect(brief(normalizeShelfLayout([], reg))).toEqual(expected);
    });

    it("drops unknown and duplicate ids and appends missing ones", () => {
        expect(normalizeShelfLayout([{ id: "x" }, { id: "added" }, { id: "added" }], reg).map((s) => s.id)).toEqual(["added", "fav", "byType", "byStatus", "byCategory"]);
    });

    it("drops entries that are not shelf entries", () => {
        expect(brief(normalizeShelfLayout([null, 3, "fav", { id: 1 }, { enabled: true }, { id: "added", enabled: false }], reg))).toEqual(["-added", "fav", "byType", "-byStatus", "-byCategory"]);
    });

    it("reads a missing enabled as on and only false as off", () => {
        const stored = [{ id: "fav" }, { id: "added", enabled: false }, { id: "byType", enabled: 0 }];
        expect(brief(normalizeShelfLayout(stored, reg)).slice(0, 3)).toEqual(["fav", "-added", "byType"]);
    });

    it("keeps the stored order and appends missing shelves", () => {
        const stored = [{ id: "byType", enabled: true }, { id: "fav", enabled: false }];
        expect(brief(normalizeShelfLayout(stored, reg))).toEqual(["byType", "-fav", "added", "-byStatus", "-byCategory"]);
    });

    it("keeps only the first enabled of an exclusive group", () => {
        expect(normalizeShelfLayout([{ id: "byStatus", enabled: true }, { id: "byType", enabled: true }], reg).filter((s) => s.enabled && s.id.startsWith("by")).map((s) => s.id)).toEqual(["byStatus"]);
    });

    it("appends a missing member of a group off when an enabled one is stored", () => {
        const r: ShelfRegistry = { ids: ["a", "b"], defaultOff: [], exclusive: [["a", "b"]] };
        expect(brief(normalizeShelfLayout([{ id: "a", enabled: true }], r))).toEqual(["a", "-b"]);
        expect(brief(normalizeShelfLayout([{ id: "b", enabled: true }], r))).toEqual(["b", "-a"]);
    });

    it("appends a missing member off when the stored one of its group is off too", () => {
        const r: ShelfRegistry = { ids: ["a", "b"], defaultOff: [], exclusive: [["a", "b"]] };
        expect(brief(normalizeShelfLayout([{ id: "a", enabled: false }], r))).toEqual(["-a", "-b"]);
        expect(brief(normalizeShelfLayout([{ id: "byStatus", enabled: false }], reg)).filter((s) => s.includes("by"))).toEqual(["-byStatus", "-byType", "-byCategory"]);
    });

    it("returns new entries and leaves the stored ones alone", () => {
        const stored = [{ id: "byType", enabled: true }, { id: "byStatus", enabled: true }];
        const result = normalizeShelfLayout(stored, reg);
        expect(stored).toEqual([{ id: "byType", enabled: true }, { id: "byStatus", enabled: true }]);
        expect(result[0]).not.toBe(stored[0]);
    });
});

describe("toggleShelf", () => {
    it("switches the others off when one of the group goes on", () => {
        expect(toggleShelf(normalizeShelfLayout(undefined, reg), "byCategory", true, reg).find((s) => s.id === "byType")?.enabled).toBe(false);
    });

    it("switches a shelf off without touching the others", () => {
        const layout = normalizeShelfLayout(undefined, reg);
        expect(brief(toggleShelf(layout, "fav", false, reg))).toEqual(["-fav", "added", "byType", "-byStatus", "-byCategory"]);
    });

    it("switches a shelf outside a group on without touching the others", () => {
        const layout = toggleShelf(normalizeShelfLayout(undefined, reg), "fav", false, reg);
        expect(brief(toggleShelf(layout, "fav", true, reg))).toEqual(["fav", "added", "byType", "-byStatus", "-byCategory"]);
    });

    it("leaves the layout equal for an unknown id and returns new objects", () => {
        const layout = normalizeShelfLayout(undefined, reg);
        const result = toggleShelf(layout, "nope", true, reg);
        expect(result).toEqual(layout);
        expect(result).not.toBe(layout);
        expect(layout.every((e, i) => e !== result[i])).toBe(true);
    });
});

describe("moveShelf", () => {
    const layout = normalizeShelfLayout(undefined, reg);

    it("moves a shelf up and down", () => {
        expect(moveShelf(layout, "added", -1).map((s) => s.id)).toEqual(["added", "fav", "byType", "byStatus", "byCategory"]);
        expect(moveShelf(layout, "added", 1).map((s) => s.id)).toEqual(["fav", "byType", "added", "byStatus", "byCategory"]);
    });

    it("returns the layout unchanged at an end", () => {
        expect(moveShelf(layout, "fav", -1)).toEqual(layout);
        expect(moveShelf(layout, "byCategory", 1)).toEqual(layout);
    });

    it("returns the layout unchanged for an unknown id", () => {
        expect(moveShelf(layout, "nope", 1)).toEqual(layout);
    });

    it("does not mutate its input", () => {
        const before = layout.map((e) => ({ ...e }));
        moveShelf(layout, "added", 1);
        expect(layout).toEqual(before);
    });
});
