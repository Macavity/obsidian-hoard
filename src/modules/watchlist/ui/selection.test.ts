import { describe, expect, it } from "vitest";
import { hiddenSelected, pruneSelection, selectStateOf, toggleMany, toggleOne } from "./selection";

describe("selection", () => {
    it("toggles one id without changing the given set", () => {
        const sel = new Set(["a"]);
        expect(toggleOne(sel, "b")).toEqual(new Set(["a", "b"]));
        expect(toggleOne(sel, "a")).toEqual(new Set());
        expect(sel).toEqual(new Set(["a"]));
    });

    it("selects or clears many ids at once", () => {
        expect(toggleMany(new Set(["a"]), ["b", "c"], true)).toEqual(new Set(["a", "b", "c"]));
        expect(toggleMany(new Set(["a", "b", "c"]), ["a", "b"], false)).toEqual(new Set(["c"]));
    });

    it("tells whether none, some or all of a group are selected", () => {
        expect(selectStateOf(new Set(), ["a", "b"])).toBe("none");
        expect(selectStateOf(new Set(["a"]), ["a", "b"])).toBe("some");
        expect(selectStateOf(new Set(["a", "b", "x"]), ["a", "b"])).toBe("all");
        expect(selectStateOf(new Set(["a"]), [])).toBe("none");
    });

    it("drops ids that vanished", () => expect(pruneSelection(new Set(["a", "b"]), new Set(["b"]))).toEqual(new Set(["b"])));

    it("counts the selected ids that are not visible", () => {
        expect(hiddenSelected(new Set(["a", "b", "c"]), ["b", "x"])).toBe(2);
        expect(hiddenSelected(new Set(["a"]), ["a"])).toBe(0);
        expect(hiddenSelected(new Set(), [])).toBe(0);
    });
});
