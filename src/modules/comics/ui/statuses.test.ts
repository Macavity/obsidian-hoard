import { describe, expect, it } from "vitest";
import { fakeComic } from "../domain/entryFakes";
import { comicStatuses } from "./statuses";

const NOW = new Date("2026-11-26T10:00:00Z");

describe("comicStatuses.change", () => {
    it("changes the status by hand without touching progress", () => {
        const a = fakeComic({ totalChapters: 10, chaptersRead: 3, status: "Reading" });
        const done = comicStatuses.change(a, "Completed", NOW);
        expect(done).toMatchObject({ status: "Completed", chaptersRead: 3, dateFinished: "", lastRead: NOW.toISOString() });
        expect(comicStatuses.change(done, "Dropped", NOW)).toMatchObject({ status: "Dropped", lastRead: NOW.toISOString() });
    });

    it("ignores a status the comics do not know", () => {
        const a = fakeComic({ status: "Reading" });
        expect(comicStatuses.change(a, "Watching", NOW)).toBe(a);
    });
});
