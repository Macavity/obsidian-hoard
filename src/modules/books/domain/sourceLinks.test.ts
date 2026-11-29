import { describe, expect, it } from "vitest";
import { sourceLinks } from "./sourceLinks";

describe("sourceLinks", () => {
    it("builds the work link from the id or a work url", () => {
        const link = [{ name: "Open Library", url: "https://openlibrary.org/works/OL1W" }];
        expect(sourceLinks({ openLibraryId: "OL1W", url: "" })).toEqual(link);
        expect(sourceLinks({ openLibraryId: "", url: "https://www.openlibrary.org/works/OL1W/x" })).toEqual(link);
    });

    it("has none without a usable id", () => {
        expect(sourceLinks({ openLibraryId: "", url: "" })).toEqual([]);
        expect(sourceLinks({ openLibraryId: "../x", url: "" })).toEqual([]);
    });
});
