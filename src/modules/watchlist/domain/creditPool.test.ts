import { describe, expect, it } from "vitest";
import { normalizeAddedCredits, searchCreditPool } from "./creditPool";

const title = (director: string[], cast: string[]) => ({ director, cast });

describe("searchCreditPool", () => {
    it("lists names not on the title first and marks the others", () => {
        const all = [title([], ["Keanu Reeves", "Hugo Weaving"]), title([], ["Keanu Reeves"])];
        expect(searchCreditPool(all, "cast", "e", ["keanu reeves"]).map((n) => [n.name, n.present])).toEqual([
            ["Hugo Weaving", false],
            ["Keanu Reeves", true],
        ]);
    });

    it("matches a substring, ignoring case, and counts per field and overall", () => {
        const all = [title(["Sam Mendes"], ["Sam Neill"]), title([], ["Sam Mendes"]), title(["Sam Mendes"], [])];
        const hits = searchCreditPool(all, "director", "SAM M", []);
        expect(hits).toEqual([{ name: "Sam Mendes", inField: 2, total: 3, present: false }]);
    });

    it("orders by count in the field, then overall, then name", () => {
        const all = [title(["B"], []), title(["A"], ["C"]), title([], ["C"]), title([], ["C"]), title(["D"], [])];
        expect(searchCreditPool(all, "director", "", []).map((n) => n.name)).toEqual(["A", "B", "D", "C"]);
    });

    it("returns at most 12 names", () => {
        const all = [title(Array.from({ length: 20 }, (_, i) => `Name ${String(i).padStart(2, "0")}`), [])];
        expect(searchCreditPool(all, "director", "name", [])).toHaveLength(12);
    });
});

describe("normalizeAddedCredits", () => {
    it("trims, drops empties, repeats and names the title already shows", () => {
        expect(normalizeAddedCredits([" Ann ", "", "ann", "Bob", "  ", "carl"], ["BOB"])).toEqual(["Ann", "carl"]);
    });
});
