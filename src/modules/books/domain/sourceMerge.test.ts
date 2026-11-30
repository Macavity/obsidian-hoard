import { describe, expect, it } from "vitest";
import { fakeBook } from "./entryFakes";
import { emptyBookSourceData } from "./sourceData";
import { adoptSource } from "./sourceMerge";

describe("adoptSource", () => {
    it("adopts pages only into an empty total and never overwrites a cover", () => {
        const data = { ...emptyBookSourceData(), pages: 898, coverUrl: "https://covers.openlibrary.org/b/id/1-L.jpg" };
        expect(adoptSource(fakeBook({ totalPages: 0 }), data).totalPages).toBe(898);
        expect(adoptSource(fakeBook({ totalPages: 500 }), data).totalPages).toBe(500);
        expect(adoptSource(fakeBook({ cover: "mine.jpg" }), data).cover).toBe("mine.jpg");
        expect(adoptSource(fakeBook(), data).cover).toBe(data.coverUrl);
    });

    it("sets id and url only when empty", () => {
        const data = { ...emptyBookSourceData(), url: "https://openlibrary.org/works/OL1W" };
        const fresh = adoptSource(fakeBook(), data, "OL1W");
        expect([fresh.openLibraryId, fresh.url]).toEqual(["OL1W", data.url]);
        const own = adoptSource(fakeBook({ openLibraryId: "OL9W", url: "https://mine.example" }), data, "OL1W");
        expect([own.openLibraryId, own.url]).toEqual(["OL9W", "https://mine.example"]);
    });

    it("replaces a malformed id with the resolved work id", () => {
        expect(adoptSource(fakeBook({ openLibraryId: "ol123w" }), emptyBookSourceData(), "OL1W").openLibraryId).toBe("OL1W");
    });

    it("keeps a malformed id when no work id was resolved", () => {
        expect(adoptSource(fakeBook({ openLibraryId: "junk" }), emptyBookSourceData()).openLibraryId).toBe("junk");
    });

    it("never empties or lowers anything, keeps progress", () => {
        const e = fakeBook({ totalPages: 300, pagesRead: 120, cover: "c.jpg", author: ["Me"] });
        expect(adoptSource(e, emptyBookSourceData())).toEqual(e);
    });
});

describe("adoptSource with a lock", () => {
    it("leaves the page total alone, also when unknown, and still fills cover, id and link", () => {
        const data = { ...emptyBookSourceData(), pages: 898, coverUrl: "c.jpg", url: "https://openlibrary.org/works/OL1W" };
        expect(adoptSource(fakeBook({ totalsLocked: true, totalPages: 0 }), data, "OL1W")).toMatchObject({ totalPages: 0, cover: "c.jpg", openLibraryId: "OL1W", url: data.url });
    });
});
