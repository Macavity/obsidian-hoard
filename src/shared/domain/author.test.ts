import { describe, expect, it } from "vitest";
import { authorToSave } from "./author";

describe("authorToSave", () => {
    const draft = (author: string[]) => ({ name: "x", author });
    it("drops the author while it is the source's, order, duplicates and outer blanks aside", () => {
        expect(authorToSave(draft([" Oda", "Mori", "Oda"]), ["Mori", "Oda"]).author).toEqual([]);
    });
    it("keeps a changed list, and any list when the source names none", () => {
        const changed = draft(["Oda", "Me"]);
        expect(authorToSave(changed, ["Oda"])).toBe(changed);
        const own = draft(["Oda"]);
        expect(authorToSave(own, [])).toBe(own);
    });
});
