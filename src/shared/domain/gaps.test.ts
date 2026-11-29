import { describe, expect, it } from "vitest";
import { categoryOf, gapIds, gapOf, gapsIn, reasonOf, type EntryGap, type GapReason } from "./gaps";

describe("categoryOf", () => {
    it.each<[GapReason, string]>([
        [{ kind: "never" }, "fillable"],
        [{ kind: "retry" }, "fillable"],
        [{ kind: "key", source: "tmdb" }, "elsewhere"],
        [{ kind: "id", source: "comicvine" }, "elsewhere"],
        [{ kind: "manual" }, "elsewhere"],
    ])("maps %j to %s", (reason, category) => {
        expect(categoryOf(reason)).toBe(category);
    });
});

describe("reasonOf", () => {
    const miss = (): GapReason => ({ kind: "manual" });
    it.each<[Parameters<typeof reasonOf>[0], GapReason]>([
        [undefined, { kind: "never" }],
        ["ok", { kind: "never" }],
        ["transient", { kind: "retry" }],
        ["nokey", { kind: "key", source: "tmdb" }],
        ["notfound", { kind: "manual" }],
    ])("maps %s", (result, reason) => {
        expect(reasonOf(result, "tmdb", miss)).toEqual(reason);
    });
});

describe("gap lists", () => {
    const gaps: EntryGap[] = [
        gapOf("a", "cover", { kind: "never" }),
        gapOf("a", "totals", { kind: "manual" }),
        gapOf("b", "cover", { kind: "retry" }),
    ];

    it("filters by category", () => {
        expect(gapsIn(gaps, "fillable").map((g) => g.gap + g.id)).toEqual(["covera", "coverb"]);
        expect(gapsIn(gaps, "elsewhere")).toHaveLength(1);
    });

    it("lists distinct ids in order", () => {
        expect(gapIds(gaps)).toEqual(["a", "b"]);
    });
});
