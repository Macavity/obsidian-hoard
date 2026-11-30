import { describe, expect, it } from "vitest";
import { fakeBook } from "../domain/entryFakes";
import { bookStatuses } from "./statuses";

const NOW = new Date("2026-11-29T10:00:00Z");

describe("bookStatuses.change", () => {
    it("stamps a newly Completed status and not other status changes", () => {
        const e = fakeBook({ status: "Reading" });
        expect(bookStatuses.change(e, "Completed", NOW).lastRead).toBe(NOW.toISOString());
        expect(bookStatuses.change(e, "Dropped", NOW)).toMatchObject({ status: "Dropped", lastRead: "" });
    });

    it("keeps progress and ignores a status the books do not know", () => {
        const e = fakeBook({ status: "Reading", pagesRead: 10, totalPages: 300 });
        expect(bookStatuses.change(e, "Completed", NOW)).toMatchObject({ pagesRead: 10, totalPages: 300 });
        expect(bookStatuses.change(e, "Watching", NOW)).toBe(e);
    });
});
