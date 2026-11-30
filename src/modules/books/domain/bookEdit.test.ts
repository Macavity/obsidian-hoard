import { describe, expect, it } from "vitest";
import { applyEdit, changedOnly, draftOf } from "./bookEdit";
import { fakeBook } from "./entryFakes";

const TODAY = "2026-11-29";

describe("draftOf", () => {
    it("reads the fields of a book", () => {
        const e = fakeBook({ author: ["Herbert"], pagesRead: 3, totalPages: 9, isbn: "123", openLibraryId: "OL1W", status: "Odd" });
        expect(draftOf(e)).toMatchObject({ name: "Dune", author: ["Herbert"], pagesRead: 3, totalPages: 9, isbn: "123", openLibraryId: "OL1W", status: "Odd" });
    });
});

describe("changedOnly", () => {
    it("keeps what changed elsewhere while the form was open and applies only the user's fields", () => {
        const opened = fakeBook({ cover: "", totalPages: 300, pagesRead: 5 });
        const draft = { ...draftOf(opened), rating: 4 };
        const now = { ...opened, cover: "https://c.jpg", totalPages: 320 };
        const after = applyEdit(now, changedOnly(now, draftOf(opened), draft), TODAY);
        expect(after).toMatchObject({ cover: "https://c.jpg", totalPages: 320, rating: 4 });
    });

    it("applies a changed platform only and keeps one changed elsewhere otherwise", () => {
        const opened = fakeBook({ platform: ["Kindle"] });
        const now = { ...opened, platform: ["Kindle", "Paperback"] };
        expect(changedOnly(now, draftOf(opened), { ...draftOf(opened), rating: 3 }).platform).toEqual(["Kindle", "Paperback"]);
        const after = applyEdit(now, changedOnly(now, draftOf(opened), { ...draftOf(opened), platform: ["Library"] }), TODAY);
        expect(after.platform).toEqual(["Library"]);
    });
});

describe("applyEdit", () => {
    it("saves no more pages read than a known total", () => {
        const before = fakeBook();
        expect(applyEdit(before, { ...draftOf(before), pagesRead: 500, totalPages: 300 }, TODAY).pagesRead).toBe(300);
        expect(applyEdit(before, { ...draftOf(before), pagesRead: 500, totalPages: 0 }, TODAY).pagesRead).toBe(500);
    });

    it("keeps the fields the form does not know", () => {
        const before = fakeBook({ favorite: true, dateFavorited: "x", dateAdded: "a", dateFinished: "f", lastRead: "l", status: "Reading" });
        const after = applyEdit(before, { ...draftOf(before), name: "New", author: ["Z"], rating: 5, isbn: "9" }, TODAY);
        expect(after).toMatchObject({ name: "New", author: ["Z"], rating: 5, isbn: "9", favorite: true, dateFavorited: "x", dateAdded: "a", dateFinished: "f", lastRead: "l", id: before.id });
    });

    it("lets a changed future release date win over the picked status, and an unchanged one never touches it", () => {
        const before = fakeBook({ status: "Reading" });
        expect(applyEdit(before, { ...draftOf(before), status: "Completed", releaseDate: "2027-01-01" }, TODAY)).toMatchObject({ status: "To be released", releaseDate: "2027-01-01" });
        const dated = fakeBook({ status: "Reading", releaseDate: "2027-01-01" });
        expect(applyEdit(dated, { ...draftOf(dated), rating: 2 }, TODAY).status).toBe("Reading");
    });
});

describe("totals lock in an edit", () => {
    it("reads and applies the lock", () => {
        const e = fakeBook({ totalsLocked: true });
        expect(draftOf(e).totalsLocked).toBe(true);
        const draft = { ...draftOf(e), totalsLocked: false };
        expect(applyEdit(e, changedOnly(e, draftOf(e), draft), TODAY).totalsLocked).toBe(false);
    });
});
