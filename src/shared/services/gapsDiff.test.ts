import { describe, expect, it } from "vitest";
import { type EntryGap, type GapKind, type GapReason, gapOf } from "../domain/gaps";
import { diffGaps } from "./gapsDiff";

const never: GapReason = { kind: "never" };
const manual: GapReason = { kind: "manual" };
const gap = (id: string, kind: GapKind, reason: GapReason): EntryGap => gapOf(id, kind, reason);

describe("diffGaps", () => {
    it("counts each fillable gap of the asked ids as filled, moved elsewhere or still open", () => {
        const before = [gap("A", "cover", never), gap("A", "totals", never), gap("B", "totals", { kind: "retry" }), gap("C", "seasonDates", never)];
        const after = [gap("A", "totals", manual), gap("B", "totals", { kind: "retry" })];
        expect(diffGaps(before, after, ["A", "B", "C"])).toEqual({ filled: 2, elsewhere: 1, open: 1 });
    });

    it("ignores ids outside the run and gaps that were not fillable before", () => {
        const before = [gap("A", "cover", never), gap("A", "totals", manual), gap("X", "cover", never)];
        const after = [gap("A", "totals", manual), gap("X", "cover", never), gap("A", "seasonDates", never)];
        expect(diffGaps(before, after, ["A"])).toEqual({ filled: 1, elsewhere: 0, open: 0 });
    });

    it("counts twelve gaps that all moved elsewhere as elsewhere, none filled", () => {
        const ids = Array.from({ length: 12 }, (_, i) => `Series/S${i}`);
        const before = ids.map((id) => gap(id, "totals", never));
        const after = ids.map((id) => gap(id, "totals", { kind: "key", source: "tmdb" }));
        expect(diffGaps(before, after, ids)).toEqual({ filled: 0, elsewhere: 12, open: 0 });
    });
});
