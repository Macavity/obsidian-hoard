import { describe, expect, it } from "vitest";
import { TYPE_FOLDERS, VaultLayout } from "../../../shared/storage/VaultLayout";
import { COMIC_FOLDER, COMIC_STATUSES, PICKABLE_COMIC_STATUSES, isComicStatus } from "./model";

describe("comic folder", () => {
    it("is one of the type folders, and the comics read only it", () => {
        expect(TYPE_FOLDERS).toContain(COMIC_FOLDER);
        expect(new VaultLayout("Hoard").classify("Hoard/Comics/Berserk.md", [COMIC_FOLDER])).toEqual({ id: "Comics/Berserk", type: "Comics" });
    });
});

describe("comic statuses", () => {
    it("are the five fixed statuses; To be released is not pickable", () => {
        expect(COMIC_STATUSES).toEqual(["Reading", "Plan to read", "Completed", "To be released", "Dropped"]);
        expect(PICKABLE_COMIC_STATUSES).not.toContain("To be released");
        expect(PICKABLE_COMIC_STATUSES).toHaveLength(4);
    });

    it("recognises only the known statuses", () => {
        expect(isComicStatus("Reading")).toBe(true);
        expect(isComicStatus("Watching")).toBe(false);
    });
});
