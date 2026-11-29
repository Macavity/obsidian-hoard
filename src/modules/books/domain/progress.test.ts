import { describe, expect, it } from "vitest";
import { fakeBook } from "./entryFakes";
import { type BookRules, changeStatus, progressPercent, setPagesRead, setTotalPages, stampRead } from "./progress";

const on: BookRules = { autoCompleteOnLastEpisode: true, setFinishDateAutomatically: true };
const manual: BookRules = { autoCompleteOnLastEpisode: false, setFinishDateAutomatically: false };
const TODAY = "2026-11-29";
const NOW = new Date("2026-11-29T10:00:00Z");

describe("progressPercent", () => {
    it("rounds, caps at 100 and is 0 for an unknown total", () => {
        expect(progressPercent(fakeBook({ pagesRead: 1, totalPages: 3 }))).toBe(33);
        expect(progressPercent(fakeBook({ pagesRead: 400, totalPages: 300 }))).toBe(100);
        expect(progressPercent(fakeBook({ pagesRead: 5, totalPages: 0 }))).toBe(0);
    });
});

describe("setPagesRead", () => {
    it("completes at the last page and reopens below it", () => {
        const done = setPagesRead(fakeBook({ status: "Reading", totalPages: 300 }), 300, on, TODAY);
        expect(done.status).toBe("Completed");
        expect(done.dateFinished).toBe(TODAY);
        const back = setPagesRead(done, 120, on, TODAY);
        expect(back.status).toBe("Reading");
        expect(back.dateFinished).toBe("");
    });

    it("never completes with an unknown total, and bounds pages", () => {
        expect(setPagesRead(fakeBook({ status: "Reading", totalPages: 0 }), 999, on, TODAY).status).toBe("Reading");
        expect(setPagesRead(fakeBook({ totalPages: 300 }), 999, on, TODAY).pagesRead).toBe(300);
        expect(setPagesRead(fakeBook({ totalPages: 300 }), -5, on, TODAY).pagesRead).toBe(0);
    });

    it("does not switch Plan to read to Reading", () => {
        expect(setPagesRead(fakeBook({ status: "Plan to read", totalPages: 300 }), 10, on, TODAY).status).toBe("Plan to read");
    });

    it("keeps an existing finish date and honours the manual rules", () => {
        const e = fakeBook({ status: "Reading", totalPages: 10, dateFinished: "2026-01-01" });
        expect(setPagesRead(e, 10, on, TODAY).dateFinished).toBe("2026-01-01");
        expect(setPagesRead(fakeBook({ status: "Reading", totalPages: 10 }), 10, manual, TODAY).status).toBe("Reading");
        expect(setPagesRead(fakeBook({ status: "Reading", totalPages: 10 }), 10, { ...on, setFinishDateAutomatically: false }, TODAY)).toMatchObject({ status: "Completed", dateFinished: "" });
    });

    it("reopens even with auto-complete off", () => {
        const done = fakeBook({ totalPages: 10, pagesRead: 10, status: "Completed", dateFinished: TODAY });
        expect(setPagesRead(done, 4, manual, TODAY)).toMatchObject({ status: "Reading", dateFinished: "" });
    });
});

describe("setTotalPages", () => {
    it("cuts pages read to a new smaller total and completes", () => {
        const e = setTotalPages(fakeBook({ status: "Reading", pagesRead: 50, totalPages: 300 }), 40, on, TODAY);
        expect(e).toMatchObject({ pagesRead: 40, totalPages: 40, status: "Completed" });
    });

    it("treats a negative total as unknown", () => {
        expect(setTotalPages(fakeBook({ pagesRead: 5 }), -3, on, TODAY)).toMatchObject({ totalPages: 0, pagesRead: 5 });
    });
});

describe("stampRead and changeStatus", () => {
    it("stamps Last Read only when pages rise", () => {
        const before = fakeBook({ pagesRead: 10, totalPages: 300 });
        expect(stampRead(before, { ...before, pagesRead: 20 }, NOW).lastRead).toBe(NOW.toISOString());
        expect(stampRead(before, { ...before, pagesRead: 5 }, NOW).lastRead).toBe("");
        expect(stampRead(before, { ...before, rating: 3 }, NOW).lastRead).toBe("");
    });

    it("stamps a newly Completed status and not other status changes", () => {
        const e = fakeBook({ status: "Reading" });
        expect(changeStatus(e, "Completed", NOW).lastRead).toBe(NOW.toISOString());
        expect(changeStatus(e, "Dropped", NOW)).toMatchObject({ status: "Dropped", lastRead: "" });
    });
});
