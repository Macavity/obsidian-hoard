import { describe, expect, it } from "vitest";
import { fakeComic } from "./entryFakes";
import { blankDraft } from "./newComic";
import { draftDeviates, editLowersTotal, removalLocks } from "./totalsLock";

const vol = (n: number) => ({ name: `Volume ${n}`, read: false, releaseDate: "" });

describe("draftDeviates", () => {
    const data = { totalVolumes: 10, totalChapters: 100 };

    it("is false without an answer or when the draft keeps the source's totals or goes above them", () => {
        expect(draftDeviates({ ...blankDraft("A"), totalChapters: 0 }, null)).toBe(false);
        expect(draftDeviates({ ...blankDraft("A"), totalChapters: 100 }, data)).toBe(false);
        expect(draftDeviates({ ...blankDraft("A"), mode: "volumes", volumeCount: 12, totalChapters: 100 }, data)).toBe(false);
    });

    it("is true for fewer volumes in volume mode or a lower chapter total", () => {
        expect(draftDeviates({ ...blankDraft("A"), mode: "volumes", volumeCount: 5, totalChapters: 100 }, data)).toBe(true);
        expect(draftDeviates({ ...blankDraft("A"), totalChapters: 80 }, data)).toBe(true);
    });
});

describe("editLowersTotal", () => {
    it("is true only for a lower total in chapter mode", () => {
        expect(editLowersTotal(fakeComic({ totalChapters: 50 }), { mode: "chapters", totalChapters: 40 })).toBe(true);
        expect(editLowersTotal(fakeComic({ totalChapters: 50 }), { mode: "chapters", totalChapters: 60 })).toBe(false);
        expect(editLowersTotal(fakeComic({ totalChapters: 50, volumes: [vol(1)] }), { mode: "volumes", totalChapters: 0 })).toBe(false);
    });
});

describe("removalLocks", () => {
    it("locks when a volume stays and the comic is not locked yet", () => {
        expect(removalLocks(fakeComic({ volumes: [vol(1), vol(2)] }))).toBe(true);
        expect(removalLocks(fakeComic({ volumes: [vol(1)] }))).toBe(false);
        expect(removalLocks(fakeComic({ volumes: [vol(1), vol(2)], totalsLocked: true }))).toBe(false);
    });
});
