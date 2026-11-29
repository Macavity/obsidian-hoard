import { describe, expect, it } from "vitest";
import { fakeBook } from "../domain/entryFakes";
import { bookFilterSections } from "./filterModel";

describe("bookFilterSections", () => {
    it("offers Status, Rating, Category and Platform", () => {
        const sections = bookFilterSections([fakeBook({ category: ["Sci-Fi"], platform: ["Print"], rating: 4 })]);
        expect(sections.map((s) => s.label)).toEqual(["Status", "Rating", "Category", "Platform"]);
    });
});
