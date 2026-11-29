import { describe, expect, it } from "vitest";
import { emptyBookSourceData } from "./sourceData";
import { shownAuthor } from "./shown";

describe("shownAuthor", () => {
    it("shows the note's author, else the source's", () => {
        const data = { ...emptyBookSourceData(), authors: ["Source"] };
        expect(shownAuthor({ author: ["Mine"] }, data)).toEqual(["Mine"]);
        expect(shownAuthor({ author: [] }, data)).toEqual(["Source"]);
        expect(shownAuthor({ author: [] })).toEqual([]);
    });
});
