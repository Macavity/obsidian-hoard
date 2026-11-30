import { describe, expect, expectTypeOf, it } from "vitest";
import type { ReadonlySettings } from "../../settings/exports";
import { TYPE_FOLDERS, VaultLayout } from "../../../shared/storage/VaultLayout";
import { BOOK_FOLDER, BOOK_STATUSES, type BookStatus, PICKABLE_BOOK_STATUSES, isBookStatus } from "./model";

describe("book folder", () => {
    it("is one of the type folders, and the books read only it", () => {
        expect(TYPE_FOLDERS).toContain(BOOK_FOLDER);
        expect(new VaultLayout("Hoard").classify("Hoard/Books/Dune.md", [BOOK_FOLDER])).toEqual({ id: "Books/Dune", type: "Books" });
    });
});

describe("book statuses", () => {
    it("are the five fixed statuses; To be released is not pickable", () => {
        expect(BOOK_STATUSES).toEqual(["Reading", "Plan to read", "Completed", "To be released", "Dropped"]);
        expect(PICKABLE_BOOK_STATUSES).not.toContain("To be released");
        expect(PICKABLE_BOOK_STATUSES).toHaveLength(4);
    });

    it("recognises only the known statuses", () => {
        expect(isBookStatus("Reading")).toBe(true);
        expect(isBookStatus("Watching")).toBe(false);
    });
});

describe("status names", () => {
    it("are the same in the book rules and in the comic colour settings, which books reuse", () => {
        expectTypeOf<keyof ReadonlySettings["comicStatusColors"]>().toEqualTypeOf<BookStatus>();
    });
});
