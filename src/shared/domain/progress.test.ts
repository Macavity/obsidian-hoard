import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { applyCompletion, boundedCount, type CompletionRules, percentOf, stampProgress } from "./progress";

const on: CompletionRules = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: true };
const today = "2026-11-29";

describe("boundedCount", () => {
    it("is a whole number from 0, capped by a max above 0", () => {
        expect(boundedCount(-3, 10)).toBe(0);
        expect(boundedCount(4.7, 10)).toBe(4);
        expect(boundedCount(12, 10)).toBe(10);
        expect(boundedCount(12, 0)).toBe(12);
    });
});

describe("percentOf", () => {
    it("rounds, caps at 100 and is 0 for an unknown total", () => {
        expect(percentOf({ read: 1, total: 3 })).toBe(33);
        expect(percentOf({ read: 400, total: 300 })).toBe(100);
        expect(percentOf({ read: 5, total: 0 })).toBe(0);
    });
});

describe("applyCompletion", () => {
    it("completes at a known total and stamps the finish date once", () => {
        const done = applyCompletion(fakeEntry({ status: "Reading" }), { read: 5, total: 5 }, on, today, "Reading");
        expect(done).toMatchObject({ status: "Completed", dateFinished: today });
        const kept = applyCompletion(fakeEntry({ status: "Reading", dateFinished: "2020-01-01" }), { read: 5, total: 5 }, on, today, "Reading");
        expect(kept.dateFinished).toBe("2020-01-01");
    });
    it("leaves the finish date alone when the rules do not stamp it, and does nothing without auto-complete", () => {
        expect(applyCompletion(fakeEntry(), { read: 5, total: 5 }, { ...on, setFinishDateAutomatically: false }, today, "Reading").dateFinished).toBe("");
        const e = fakeEntry({ status: "Reading" });
        expect(applyCompletion(e, { read: 5, total: 5 }, { ...on, autoCompleteOnLastEpisode: false }, today, "Reading")).toBe(e);
    });
    it("never completes on an unknown total", () => {
        expect(applyCompletion(fakeEntry({ status: "Reading" }), { read: 5, total: 0 }, on, today, "Reading").status).toBe("Reading");
    });
    it("reopens a completed entry below the total as the given status", () => {
        const e = fakeEntry({ status: "Completed", dateFinished: today });
        expect(applyCompletion(e, { read: 2, total: 5 }, on, today, "Reading")).toMatchObject({ status: "Reading", dateFinished: "" });
    });
});

describe("stampProgress", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    const e = { ...fakeEntry({ status: "Reading" }), lastRead: "" };
    it("stamps when more is read or the entry newly is Completed", () => {
        expect(stampProgress("lastRead", e, e, true, now).lastRead).toBe(now.toISOString());
        expect(stampProgress("lastRead", e, { ...e, status: "Completed" }, false, now).lastRead).toBe(now.toISOString());
    });
    it("keeps the stamp otherwise", () => {
        const done = { ...e, status: "Completed" };
        expect(stampProgress("lastRead", done, done, false, now)).toBe(done);
    });
    it("stamps the named field only", () => {
        const w = { ...fakeEntry({ status: "Watching" }), lastRead: "kept", lastWatched: "" };
        expect(stampProgress("lastWatched", w, w, true, now)).toEqual({ ...w, lastWatched: now.toISOString() });
    });
});
