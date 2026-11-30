import { describe, expect, it } from "vitest";
import { emptyBookSourceData } from "./sourceData";

describe("emptyBookSourceData", () => {
    it("is empty and fresh each call", () => {
        const a = emptyBookSourceData();
        expect(a).toEqual({ authors: [], year: "", coverUrl: "", pages: 0, isbns: [], url: "" });
        a.authors.push("x");
        expect(emptyBookSourceData().authors).toEqual([]);
    });
});
