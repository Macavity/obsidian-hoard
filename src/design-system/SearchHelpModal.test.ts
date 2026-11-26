import type { App } from "obsidian";
import { afterEach, describe, expect, it } from "vitest";
import { openSearchHelp, type SearchHelpTexts } from "./SearchHelpModal";

const app = {} as App;
const TEXTS: SearchHelpTexts = {
    title: "Search tips",
    intro: "Type words.",
    examples: ["both", "phrase", "field", "either", "minus", "range", "mix"],
    searches: "Searches",
    numberRanges: "Number ranges",
    note: "Unknown prefixes stay text.",
};
const FIELDS = [
    { name: "title", text: true, number: false },
    { name: "year", text: true, number: true },
    { name: "rating", text: false, number: true },
];

const modal = (): HTMLElement => {
    const el = document.body.querySelector<HTMLElement>(".modal");
    if (!el) throw new Error("no modal open");
    return el;
};
const texts = (sel: string): string[] => Array.from(modal().querySelectorAll(sel)).map((e) => e.textContent ?? "");

afterEach(() => document.body.empty());

describe("openSearchHelp", () => {
    it("shows title, intro and note", () => {
        openSearchHelp(app, TEXTS, FIELDS);
        expect(modal().querySelector(".modal-title")?.textContent).toBe("Search tips");
        expect(texts(".hoard-search-help__intro")).toEqual(["Type words."]);
        expect(texts(".hoard-search-help__note")).toEqual(["Unknown prefixes stay text."]);
    });

    it("lists seven examples with coloured query parts and their explanations", () => {
        openSearchHelp(app, TEXTS, FIELDS);
        expect(texts(".hoard-search-help__says")).toEqual(TEXTS.examples);
        const queries = texts(".hoard-search-help__query");
        expect(queries).toHaveLength(7);
        expect(queries[2]).toBe("director:red");
        expect(queries[5]).toBe("year:>2020");
        expect(modal().querySelectorAll(".hoard-search-help__query-field").length).toBeGreaterThan(0);
        expect(modal().querySelectorAll(".hoard-search-help__query-operator").length).toBeGreaterThan(0);
        expect(modal().querySelectorAll(".hoard-search-help__query-value").length).toBeGreaterThan(0);
    });

    it("shows text chips and number chips with their headings", () => {
        openSearchHelp(app, TEXTS, FIELDS);
        expect(texts(".hoard-search-help__fields-title")).toEqual(["Searches", "Number ranges"]);
        const [textChips, numberChips] = Array.from(modal().querySelectorAll(".hoard-search-help__chips"));
        expect(Array.from(textChips?.children ?? []).map((c) => c.textContent)).toEqual(["title", "year"]);
        expect(Array.from(numberChips?.children ?? []).map((c) => c.textContent)).toEqual(["year:", "rating:"]);
    });

    it("omits the number section without number fields and marks empty text fields", () => {
        openSearchHelp(app, TEXTS, []);
        expect(texts(".hoard-search-help__fields-title")).toEqual(["Searches"]);
        expect(texts(".hoard-search-help__chip")).toEqual(["—"]);
    });
});
