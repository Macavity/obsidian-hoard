import { describe, expect, it } from "vitest";
import { MAX_EPISODE } from "../../../shared/domain/episodeRange";
import { formatProgress } from "../../../shared/domain/history";
import { fakeBook } from "./entryFakes";
import { bookHistoryOf } from "./history";

const empty = { counts: {}, names: [] };

describe("bookHistoryOf", () => {
    it("records pages read up as a page range", () => {
        const got = bookHistoryOf(fakeBook({ pagesRead: 120 }), fakeBook({ pagesRead: 180 }));
        expect(got).toHaveLength(1);
        const change = got[0];
        if (change?.action !== "read") throw new Error("expected a read change");
        expect(formatProgress(change.added)).toBe("p: 121-180");
        expect(change.removed).toEqual(empty);
    });

    it("records pages taken back", () => {
        const got = bookHistoryOf(fakeBook({ pagesRead: 15 }), fakeBook({ pagesRead: 13 }));
        expect(got).toEqual([{ action: "read", added: empty, removed: { counts: { p: [14, 15] }, names: [] } }]);
    });

    it("cuts a jump beyond the maximum", () => {
        const got = bookHistoryOf(fakeBook({ pagesRead: MAX_EPISODE - 1 }), fakeBook({ pagesRead: MAX_EPISODE + 5 }));
        expect(got[0]).toMatchObject({ added: { counts: { p: [MAX_EPISODE] } } });
    });

    it("records status and rating after read", () => {
        const got = bookHistoryOf(fakeBook({ status: "Reading", rating: 0, pagesRead: 1 }), fakeBook({ status: "Completed", rating: 8, pagesRead: 2 }));
        expect(got.map((c) => c.action)).toEqual(["read", "status", "rating"]);
        expect(got[1]).toEqual({ action: "status", from: "Reading", to: "Completed" });
        expect(got[2]).toEqual({ action: "rating", value: 8 });
    });

    it("records nothing when nothing changed", () => {
        expect(bookHistoryOf(fakeBook(), fakeBook())).toEqual([]);
    });
});
