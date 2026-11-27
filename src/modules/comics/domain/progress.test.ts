import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import type { Volume } from "./model";
import {
    changeStatus,
    clearVolumes,
    fillVolumes,
    progressPercent,
    readCount,
    setChaptersRead,
    setTotalChapters,
    stampRead,
    toChapterMode,
    toggleVolume,
    totalCount,
    toVolumeMode,
    trackingMode,
} from "./progress";

const RULES = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: true };
const MANUAL = { autoCompleteOnLastEpisode: false, setFinishDateAutomatically: false };
const TODAY = "2026-11-26";

const vol = (name: string, read = false, releaseDate = ""): Volume => ({ name, read, releaseDate });

describe("chapter mode", () => {
    it("completes on the last chapter and stamps the finish date", () => {
        const e = setChaptersRead(fakeComic({ totalChapters: 3, chaptersRead: 2, status: "Reading" }), 3, RULES, TODAY);
        expect(e).toMatchObject({ status: "Completed", dateFinished: TODAY, chaptersRead: 3 });
    });

    it("reopens when a chapter is taken back", () => {
        const done = fakeComic({ totalChapters: 3, chaptersRead: 3, status: "Completed", dateFinished: TODAY });
        expect(setChaptersRead(done, 2, RULES, TODAY)).toMatchObject({ status: "Reading", dateFinished: "" });
    });

    it("reopens even with auto-complete off", () => {
        const done = fakeComic({ totalChapters: 3, chaptersRead: 3, status: "Completed", dateFinished: TODAY });
        expect(setChaptersRead(done, 1, MANUAL, TODAY)).toMatchObject({ status: "Reading", dateFinished: "" });
    });

    it("never completes with an unknown total, and does not clamp", () => {
        const e = setChaptersRead(fakeComic({ totalChapters: 0, status: "Reading" }), 57, RULES, TODAY);
        expect(e).toMatchObject({ status: "Reading", chaptersRead: 57 });
        expect(progressPercent(e, TODAY)).toBe(0);
    });

    it("clamps to 0 and, with a known total, to the total", () => {
        const e = fakeComic({ totalChapters: 10, chaptersRead: 4, status: "Reading" });
        expect(setChaptersRead(e, -3, RULES, TODAY).chaptersRead).toBe(0);
        expect(setChaptersRead(e, 99, MANUAL, TODAY).chaptersRead).toBe(10);
    });

    it("keeps the finish date that is already set and stamps none when the switch is off", () => {
        const e = fakeComic({ totalChapters: 2, chaptersRead: 1, status: "Reading", dateFinished: "2020-01-01" });
        expect(setChaptersRead(e, 2, RULES, TODAY).dateFinished).toBe("2020-01-01");
        const off = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: false };
        expect(setChaptersRead({ ...e, dateFinished: "" }, 2, off, TODAY)).toMatchObject({ status: "Completed", dateFinished: "" });
    });

    it("does not complete with auto-complete off", () => {
        const e = setChaptersRead(fakeComic({ totalChapters: 3, status: "Reading" }), 3, MANUAL, TODAY);
        expect(e.status).toBe("Reading");
    });

    it("sets the total, clamps what was read and completes when the total is reached", () => {
        const e = fakeComic({ totalChapters: 0, chaptersRead: 12, status: "Reading" });
        expect(setTotalChapters(e, 10, RULES, TODAY)).toMatchObject({ totalChapters: 10, chaptersRead: 10, status: "Completed" });
        expect(setTotalChapters(e, 20, RULES, TODAY)).toMatchObject({ totalChapters: 20, chaptersRead: 12, status: "Reading" });
        expect(setTotalChapters(e, -1, RULES, TODAY)).toMatchObject({ totalChapters: 0, chaptersRead: 12 });
    });

    it("counts chapters and rounds the percent", () => {
        const e = fakeComic({ totalChapters: 3, chaptersRead: 1 });
        expect(trackingMode(e)).toBe("chapters");
        expect(readCount(e, TODAY)).toBe(1);
        expect(totalCount(e, TODAY)).toBe(3);
        expect(progressPercent(e, TODAY)).toBe(33);
    });

    it("caps the percent at 100 for a counter above the total", () => {
        expect(progressPercent(fakeComic({ totalChapters: 3, chaptersRead: 5 }), TODAY)).toBe(100);
    });
});

describe("volume mode", () => {
    it("leaves a future volume out of total and completion", () => {
        const vols = [vol("Volume 1"), vol("Volume 2", false, "2027-03-01")];
        const e = toggleVolume(fakeComic({ volumes: vols, status: "Reading" }), 0, RULES, TODAY);
        expect(totalCount(e, TODAY)).toBe(1);
        expect(e.status).toBe("Completed");
    });

    it("volumes win over a chapter counter, which stays", () => {
        const e = fakeComic({ chaptersRead: 12, totalChapters: 40, volumes: [vol("Volume 1", true)] });
        expect(trackingMode(e)).toBe("volumes");
        expect(readCount(e, TODAY)).toBe(1);
        expect(toChapterMode(e)).toMatchObject({ volumes: [], chaptersRead: 12 });
    });

    it("toggles back and reopens", () => {
        const done = fakeComic({ volumes: [vol("Volume 1", true)], status: "Completed", dateFinished: TODAY });
        expect(toggleVolume(done, 0, RULES, TODAY)).toMatchObject({ status: "Reading", dateFinished: "", volumes: [vol("Volume 1")] });
    });

    it("leaves the entry alone for a volume that does not exist", () => {
        const e = fakeComic({ volumes: [vol("Volume 1")] });
        expect(toggleVolume(e, 3, RULES, TODAY)).toBe(e);
    });

    it("never completes without a released volume", () => {
        const e = fakeComic({ volumes: [vol("Volume 1", false, "2027-01-01")], status: "Reading" });
        expect(fillVolumes(e, RULES, TODAY).status).toBe("Reading");
        expect(progressPercent(e, TODAY)).toBe(0);
    });

    it("fills the released volumes and clears all", () => {
        const e = fakeComic({ volumes: [vol("Volume 1"), vol("Volume 2"), vol("Volume 3", false, "2027-01-01")], status: "Reading" });
        const full = fillVolumes(e, RULES, TODAY);
        expect(full.volumes.map((v) => v.read)).toEqual([true, true, false]);
        expect(full).toMatchObject({ status: "Completed", dateFinished: TODAY });
        expect(progressPercent(full, TODAY)).toBe(100);
        const cleared = clearVolumes(full, RULES, TODAY);
        expect(cleared.volumes.every((v) => !v.read)).toBe(true);
        expect(cleared).toMatchObject({ status: "Reading", dateFinished: "" });
    });
});

describe("mode switch", () => {
    it("creates Volume 1…N unread and keeps the chapter counter", () => {
        const e = toVolumeMode(fakeComic({ chaptersRead: 7, totalChapters: 30 }), 3);
        expect(e.volumes).toEqual([vol("Volume 1"), vol("Volume 2"), vol("Volume 3")]);
        expect(e).toMatchObject({ chaptersRead: 7, totalChapters: 30 });
        expect(trackingMode(e)).toBe("volumes");
    });

    it("creates one volume for a count below 1: volume mode is having volumes", () => {
        expect(toVolumeMode(fakeComic(), 0).volumes).toEqual([{ name: "Volume 1", read: false, releaseDate: "" }]);
    });
});

describe("Last Read and status", () => {
    it("does not stamp when a volume is removed in front of a read one", () => {
        const v = (read: boolean): Volume => ({ name: "V", read, releaseDate: "" });
        const before = fakeComic({ volumes: [v(false), v(true)], lastRead: "old" });
        expect(stampRead(before, { ...before, volumes: [v(true)] }, new Date(2026, 10, 27)).lastRead).toBe("old");
    });

    const now = new Date("2026-11-26T10:00:00Z");

    it("stamps Last Read on a rise only", () => {
        const a = fakeComic({ chaptersRead: 1 });
        expect(stampRead(a, { ...a, chaptersRead: 2 }, now).lastRead).toBe(now.toISOString());
        expect(stampRead({ ...a, chaptersRead: 2 }, a, now).lastRead).toBe(a.lastRead);
    });

    it("stamps a newly ticked volume, not one taken back", () => {
        const a = fakeComic({ volumes: [vol("Volume 1"), vol("Volume 2", true)] });
        const ticked = { ...a, volumes: [vol("Volume 1", true), vol("Volume 2", true)] };
        expect(stampRead(a, ticked, now).lastRead).toBe(now.toISOString());
        expect(stampRead(ticked, a, now).lastRead).toBe(a.lastRead);
    });

    it("stamps a newly Completed entry, not one that stays Completed", () => {
        const a = fakeComic({ status: "Reading" });
        expect(stampRead(a, { ...a, status: "Completed" }, now).lastRead).toBe(now.toISOString());
        const done = { ...a, status: "Completed" };
        expect(stampRead(done, { ...done, rating: 4 }, now).lastRead).toBe("");
    });

    it("changes the status by hand without touching progress", () => {
        const a = fakeComic({ totalChapters: 10, chaptersRead: 3, status: "Reading" });
        const done = changeStatus(a, "Completed", now);
        expect(done).toMatchObject({ status: "Completed", chaptersRead: 3, dateFinished: "", lastRead: now.toISOString() });
        expect(changeStatus(done, "Dropped", now)).toMatchObject({ status: "Dropped", lastRead: now.toISOString() });
    });
});
