import { describe, expect, it } from "vitest";
import {
    counterChange,
    entryChanges,
    applyHistory,
    formatHistoryLine,
    formatProgress,
    localStamp,
    parseHistoryLine,
    parseProgress,
    readHistory,
    rebaseHistory,
} from "./history";

const at = (d: number, h = 19, m = 4) => new Date(2026, 10, d, h, m);
const P = (counts: Record<string, number[]> = {}, names: string[] = []) => ({ counts, names });

describe("history line", () => {
    it("round-trips", () => {
        const line = "2026-11-29 19:04 · watched · S1: 3-5; S2: 1";
        expect(formatHistoryLine(parseHistoryLine(line)!)).toBe(line);
    });
    it("treats unknown actions, bad dates and empty details as foreign", () => {
        for (const l of ["2026-11-29 19:04 · liked · x", "29.11. · status · a → b", "2026-11-29 19:04 · rating · ", "hello"]) {
            expect(parseHistoryLine(l)).toBeUndefined();
        }
    });
    it("rejects impossible calendar dates and times", () => {
        for (const l of ["2026-02-30 19:04 · rating · 8", "2026-11-29 24:00 · rating · 8", "2026-13-01 10:00 · rating · 8"]) {
            expect(parseHistoryLine(l)).toBeUndefined();
        }
    });
    it("formats the local time", () => expect(localStamp(at(29, 7, 5))).toBe("2026-11-29 07:05"));
});

describe("progress detail", () => {
    it("round-trips counts and names", () => {
        const p = P({ S1: [3, 4, 5], S2: [1] });
        expect(formatProgress(p)).toBe("S1: 3-5; S2: 1");
        expect(parseProgress("S1: 3-5; S2: 1")).toEqual(p);
        expect(formatProgress(P({}, ["Vol. 3", "Vol. 4"]))).toBe("Vol. 3; Vol. 4");
    });
    it("keeps a name with a separator on one group", () => {
        expect(formatProgress(P({}, ["A; B · C"]))).toBe("A B C");
    });
    it("puts numbered groups first, in natural label order", () => {
        expect(formatProgress(P({ S10: [1], S2: [4], Ch: [12, 13, 14, 15] }, ["Vol. 1"]))).toBe("Ch: 12-15; S2: 4; S10: 1; Vol. 1");
    });
    it("reads a group with an unreadable range as a name and rejects an empty detail", () => {
        expect(parseProgress("Book: Part 2; Ch: 1")).toEqual(P({ Ch: [1] }, ["Book: Part 2"]));
        expect(parseProgress("")).toBeUndefined();
    });
});

describe("readHistory", () => {
    it("is tolerant and drops exact duplicates", () => {
        const l = "2026-11-29 19:04 · rating · 8";
        expect(readHistory([l, l, 3, "foreign"])).toEqual([{ at: "2026-11-29 19:04", action: "rating", detail: "8" }]);
        expect(readHistory("x")).toEqual([]);
    });
});

describe("applyHistory", () => {
    const watched = (added: Record<string, number[]>, removed: Record<string, number[]> = {}) =>
        ({ action: "watched", added: P(added), removed: P(removed) }) as const;

    it("appends a new line", () => {
        expect(applyHistory([], [watched({ S1: [3] })], at(29))).toEqual(["2026-11-29 19:04 · watched · S1: 3"]);
    });
    it("merges into today's line of the same action and stamps the latest time", () => {
        const out = applyHistory(["2026-11-29 19:04 · watched · S1: 3"], [watched({ S1: [4, 5] })], at(29, 20, 0));
        expect(out).toEqual(["2026-11-29 20:00 · watched · S1: 3-5"]);
    });
    it("a take-back empties and drops today's line", () => {
        expect(applyHistory(["2026-11-29 19:04 · watched · S1: 3"], [watched({}, { S1: [3] })], at(29))).toEqual([]);
    });
    it("never touches earlier days or foreign elements", () => {
        const old = ["2026-11-28 19:04 · watched · S1: 1", "mine", 7];
        expect(applyHistory(old, [watched({}, { S1: [1] })], at(29))).toEqual(old);
    });
    it("status keeps the first from and drops a round trip", () => {
        const s = (from: string, to: string) => ({ action: "status", from, to }) as const;
        expect(applyHistory(["2026-11-29 19:04 · status · Plan to watch → Watching"], [s("Watching", "Completed")], at(29)))
            .toEqual(["2026-11-29 19:04 · status · Plan to watch → Completed"]);
        expect(applyHistory(["2026-11-29 19:04 · status · Watching → Completed"], [s("Completed", "Watching")], at(29))).toEqual([]);
        expect(applyHistory([], [s("Watching", "Watching")], at(29))).toEqual([]);
    });
    it("rating: last value wins", () => {
        expect(applyHistory(["2026-11-29 19:04 · rating · 6"], [{ action: "rating", value: 8 }], at(29))).toEqual(["2026-11-29 19:04 · rating · 8"]);
    });
    it("joins several of today's lines of one action first (sync merge)", () => {
        const two = ["2026-11-29 18:00 · watched · S1: 1", "2026-11-29 18:30 · watched · S1: 2"];
        expect(applyHistory(two, [watched({ S1: [3] })], at(29))).toEqual(["2026-11-29 19:04 · watched · S1: 1-3"]);
    });
    it("keeps the merged line at the position of the first of today's lines", () => {
        const lines = ["2026-11-29 18:00 · read · Ch: 1", "x", "2026-11-29 18:10 · rating · 5", "2026-11-29 18:30 · read · Vol. 2"];
        const read = { action: "read", added: P({ Ch: [2] }), removed: P() } as const;
        expect(applyHistory(lines, [read, { action: "rating", value: 7 }], at(29))).toEqual([
            "2026-11-29 19:04 · read · Ch: 1-2; Vol. 2",
            "x",
            "2026-11-29 19:04 · rating · 7",
        ]);
    });
    it("merges today's lines in time order, not in note order", () => {
        const status = ["2026-11-29 18:00 · status · Watching → Completed", "2026-11-29 10:00 · status · Plan to watch → Watching"];
        expect(applyHistory(status, [{ action: "status", from: "Completed", to: "Dropped" }], at(29)))
            .toEqual(["2026-11-29 19:04 · status · Plan to watch → Dropped"]);
    });
    it("removes a volume whose name reads like a count group", () => {
        const added = applyHistory([], [{ action: "read", added: P({}, ["Part: 2"]), removed: P() }], at(29));
        expect(added).toEqual(["2026-11-29 19:04 · read · Part: 2"]);
        expect(applyHistory(added, [{ action: "read", added: P(), removed: P({}, ["Part: 2"]) }], at(29))).toEqual([]);
        expect(applyHistory(added, [{ action: "read", added: P({}, ["Part: 2"]), removed: P() }], at(29))).toEqual(added);
    });
    it("removes a name and an empty count group", () => {
        const lines = ["2026-11-29 18:00 · read · Ch: 1; Vol. 2"];
        const read = { action: "read", added: P(), removed: P({ Ch: [1] }, ["Vol. 2"]) } as const;
        expect(applyHistory(lines, [read], at(29))).toEqual([]);
    });
});

describe("rebaseHistory", () => {
    it("keeps a line another device synced in meanwhile", () => {
        const base = ["2026-11-28 10:00 · rating · 7"];
        const next = [...base, "2026-11-29 19:04 · watched · S1: 3"];
        const current = [...base, "2026-11-29 08:00 · status · Watching → Completed"];
        expect(rebaseHistory(current, base, next)).toEqual([...current, "2026-11-29 19:04 · watched · S1: 3"]);
    });
    it("replaces the line the edit merged and joins a synced line of the same day and action", () => {
        const base = ["2026-11-29 18:00 · watched · S1: 1"];
        const next = ["2026-11-29 19:04 · watched · S1: 1-2"];
        const current = [...base, "2026-11-29 18:30 · watched · S2: 5"];
        expect(rebaseHistory(current, base, next)).toEqual(["2026-11-29 19:04 · watched · S1: 1-2; S2: 5"]);
    });
    it("starts from an empty list when the note holds none", () => {
        expect(rebaseHistory(null, [], ["2026-11-29 19:04 · rating · 8"])).toEqual(["2026-11-29 19:04 · rating · 8"]);
    });
    it("returns undefined when nothing is left", () => {
        const base = ["2026-11-29 18:00 · watched · S1: 1"];
        expect(rebaseHistory(base, base, [])).toBeUndefined();
        expect(rebaseHistory(undefined, [], [])).toBeUndefined();
    });
    it("keeps a synced line when the edit removes its own", () => {
        const base = ["2026-11-29 18:00 · watched · S1: 1"];
        const synced = "2026-11-28 10:00 · rating · 7";
        expect(rebaseHistory([...base, synced], base, [])).toEqual([synced]);
    });
    it("takes the latest time of the merged lines", () => {
        const next = ["2026-11-29 09:00 · status · Watching → Completed"];
        const current = ["2026-11-29 07:00 · status · Plan to watch → Watching"];
        expect(rebaseHistory(current, [], next)).toEqual(["2026-11-29 09:00 · status · Plan to watch → Completed"]);
    });
    it("merges a day's lines in time order, not in note order", () => {
        const status = ["2026-11-29 19:00 · status · Watching → Completed", "2026-11-29 10:00 · status · Plan to watch → Watching"];
        expect(rebaseHistory(status, [], ["2026-11-29 19:05 · rating · 8"])).toEqual([
            "2026-11-29 19:00 · status · Plan to watch → Completed",
            "2026-11-29 19:05 · rating · 8",
        ]);
        const rating = ["2026-11-29 19:00 · rating · 9", "2026-11-29 10:00 · rating · 5"];
        expect(rebaseHistory(rating, [], ["2026-11-29 19:05 · status · Watching → Completed"])).toEqual([
            "2026-11-29 19:00 · rating · 9",
            "2026-11-29 19:05 · status · Watching → Completed",
        ]);
    });
    it("keeps a value that is no list as the first element", () => {
        expect(rebaseHistory("my note", [], ["2026-11-29 19:04 · rating · 8"])).toEqual(["my note", "2026-11-29 19:04 · rating · 8"]);
    });
});

describe("counterChange", () => {
    it("adds the numbers of a rise and removes those of a fall, under the group", () => {
        expect(counterChange("p", 2, 4)).toEqual({ action: "read", added: { counts: { p: [3, 4] }, names: [] }, removed: { counts: {}, names: [] } });
        expect(counterChange("Ch", 4, 2)).toEqual({ action: "read", added: { counts: {}, names: [] }, removed: { counts: { Ch: [3, 4] }, names: [] } });
    });
    it("is undefined without a change and cuts at the maximum", () => {
        expect(counterChange("p", 3, 3)).toBeUndefined();
        const big = counterChange("p", 9_999, 20_000);
        expect(big?.action === "read" ? big.added.counts.p : []).toEqual([10_000]);
    });
});

describe("entryChanges", () => {
    const read = counterChange("p", 0, 1);
    it("lists the read change, then status and rating", () => {
        expect(entryChanges({ status: "A", rating: 0 }, { status: "B", rating: 7 }, read)).toEqual([
            read,
            { action: "status", from: "A", to: "B" },
            { action: "rating", value: 7 },
        ]);
    });
    it("is empty when nothing it records changed", () => {
        expect(entryChanges({ status: "A", rating: 1 }, { status: "A", rating: 1 }, undefined)).toEqual([]);
    });
});
