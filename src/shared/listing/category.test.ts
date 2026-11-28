import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { usedCategories, usedNames, usedPlatforms } from "./category";

describe("usedCategories", () => {
    it("lists every category once, ignoring case, first spelling kept, sorted", () => {
        const entries = [fakeEntry({ category: ["Noir", "heist"] }), fakeEntry({ category: ["Heist", " Crime "] }), fakeEntry({ category: [""] })];
        expect(usedCategories(entries)).toEqual(["Crime", "heist", "Noir"]);
    });

    it("is empty without categories", () => {
        expect(usedCategories([fakeEntry()])).toEqual([]);
    });
});

describe("usedNames", () => {
    it("lists the names of several lists once, ignoring case and blanks, sorted", () => {
        expect(usedNames([["Oda", "  "], ["oda", "Kishimoto"], []])).toEqual(["Kishimoto", "Oda"]);
    });
});

describe("usedPlatforms", () => {
    it("lists used platforms once, first spelling wins", () => {
        expect(usedPlatforms([{ platform: ["Netflix"] }, { platform: ["netflix", "Print"] }])).toEqual(["Netflix", "Print"]);
    });
});
