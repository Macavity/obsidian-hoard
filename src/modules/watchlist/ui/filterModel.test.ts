import { describe, expect, it } from "vitest";
import { movie } from "../domain/entryFakes";
import { NO_FILTERS, type ListFilters } from "../../../shared/listing/listFilter";
import { filterSections, fromDraft, toDraft } from "./filterModel";

describe("filterModel", () => {
    it("maps the stored filters to a draft and back", () => {
        const filters: ListFilters = {
            favoritesOnly: true,
            recentlyArrivedOnly: true,
            ratingEmptyOnly: true,
            typeExclude: ["Anime"],
            statusExclude: ["Dropped"],
            ratingExclude: ["1★"],
            priorityExclude: [""],
            categoryExclude: ["Noir"],
        };
        const draft = toDraft(filters);
        expect([...draft.exclusives].sort()).toEqual(["ratingEmpty", "recentlyArrived"]);
        expect(draft.excludes["category"]).toEqual(new Set(["Noir"]));
        expect(fromDraft(draft)).toEqual(filters);
        expect(fromDraft(toDraft(NO_FILTERS))).toEqual(NO_FILTERS);
    });

    it("reads a draft without a section as nothing left out", () => {
        expect(fromDraft({ excludes: {}, exclusives: new Set(), favoritesOnly: false })).toEqual(NO_FILTERS);
    });

    it("builds the sections from the entries and the priorities", () => {
        const sections = filterSections([movie({ category: ["Noir", "noir"], rating: 2.5 })], { priorities: [{ name: "High", color: "#f00" }] });
        expect(sections.map((s) => [s.id, s.options.map((o) => o.value), s.exclusive?.id])).toEqual([
            ["type", ["Movie", "Series", "Anime"], undefined],
            ["status", ["Watching", "Plan to watch", "Completed", "To be released", "Dropped"], "recentlyArrived"],
            ["rating", ["1★", "2★", "2½★", "3★", "4★", "5★"], "ratingEmpty"],
            ["priority", ["High", ""], undefined],
            ["category", ["Noir", ""], undefined],
        ]);
    });
});
