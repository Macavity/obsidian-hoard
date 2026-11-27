import { describe, expect, it } from "vitest";
import { SOURCE_KINDS } from "../../../shared/api/comicTypes";
import { categoryForKind, DEFAULT_KIND_MAP } from "./sourceKind";

describe("categoryForKind", () => {
    it("maps a source kind to the user's category, or to none", () => {
        expect(categoryForKind("Manhwa", { ...DEFAULT_KIND_MAP, Manhwa: "Webtoon" })).toEqual(["Webtoon"]);
        expect(categoryForKind("Manga", { ...DEFAULT_KIND_MAP, Manga: "" })).toEqual([]);
    });

    it("maps each kind to the category of its name by default, and no kind to none", () => {
        for (const kind of SOURCE_KINDS) expect(categoryForKind(kind, DEFAULT_KIND_MAP)).toEqual([kind]);
        expect(categoryForKind("", DEFAULT_KIND_MAP)).toEqual([]);
        expect(categoryForKind("Comic", { ...DEFAULT_KIND_MAP, Comic: "  " })).toEqual([]);
    });
});
