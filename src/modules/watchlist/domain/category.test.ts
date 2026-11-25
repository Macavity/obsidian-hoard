import { describe, expect, it } from "vitest";
import { movie } from "./entryFakes";
import { usedCategories } from "./category";

describe("usedCategories", () => {
    it("lists every category once, ignoring case, first spelling kept, sorted", () => {
        const entries = [movie({ category: ["Noir", "heist"] }), movie({ category: ["Heist", " Crime "] }), movie({ category: [""] })];
        expect(usedCategories(entries)).toEqual(["Crime", "heist", "Noir"]);
    });

    it("is empty without categories", () => {
        expect(usedCategories([movie()])).toEqual([]);
    });
});
