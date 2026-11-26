import { describe, expect, it } from "vitest";
import { fakeEntry } from "../../../test/helpers/fakeEntry";
import { usedCategories } from "./category";

describe("usedCategories", () => {
    it("lists every category once, ignoring case, first spelling kept, sorted", () => {
        const entries = [fakeEntry({ category: ["Noir", "heist"] }), fakeEntry({ category: ["Heist", " Crime "] }), fakeEntry({ category: [""] })];
        expect(usedCategories(entries)).toEqual(["Crime", "heist", "Noir"]);
    });

    it("is empty without categories", () => {
        expect(usedCategories([fakeEntry()])).toEqual([]);
    });
});
