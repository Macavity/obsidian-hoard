import { describe, expect, it } from "vitest";
import { NO_FILTERS, type ListFilters } from "../shared/listing/listFilter";
import { fromDraft, toDraft } from "./ListPopovers";

describe("list filter draft", () => {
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
            platformExclude: ["Netflix"],
        };
        const draft = toDraft(filters);
        expect([...draft.exclusives].sort()).toEqual(["ratingEmpty", "recentlyArrived"]);
        expect(draft.excludes["category"]).toEqual(new Set(["Noir"]));
        expect(fromDraft(draft)).toEqual(filters);
        expect(fromDraft(toDraft(NO_FILTERS))).toEqual(NO_FILTERS);
    });

    it("round-trips platformExclude through the draft", () => {
        const f = { ...NO_FILTERS, platformExclude: ["Netflix"] };
        expect(fromDraft(toDraft(f))).toEqual(f);
    });

    it("reads a draft without a section as nothing left out", () => {
        expect(fromDraft({ excludes: {}, exclusives: new Set(), favoritesOnly: false })).toEqual(NO_FILTERS);
    });
});
