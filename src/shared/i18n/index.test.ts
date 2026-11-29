import { afterEach, describe, expect, it, vi } from "vitest";
import de from "./de";
import en from "./en";
import { setLanguage, t } from "./index";

type Plural = { one: string; other: string; zero?: string };
type Leaf = string | Plural;

function isPlural(v: unknown): v is Plural {
    return typeof v === "object" && v !== null && "one" in v && typeof v.one === "string" && "other" in v && typeof v.other === "string";
}

function flatten(node: object, prefix = "", out = new Map<string, Leaf>()): Map<string, Leaf> {
    for (const [k, v] of Object.entries(node) as [string, unknown][]) {
        const path = prefix ? `${prefix}.${k}` : k;
        if (typeof v === "string" || isPlural(v)) out.set(path, v);
        else if (typeof v === "object" && v !== null) flatten(v, path, out);
    }
    return out;
}

const enLeaves = flatten(en);
const deLeaves = flatten(de);

function placeholders(s: string): string {
    return [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(",");
}

function forms(leaf: Leaf): [string, string][] {
    return typeof leaf === "string" ? [["", leaf]] : Object.entries(leaf);
}

/** Every form of every en leaf that has a de leaf, with its de counterpart (undefined when that form is missing). */
function formPairs(): { label: string; form: string; enText: string; deText: string | undefined }[] {
    return [...enLeaves].flatMap(([path, enLeaf]) => {
        const deLeaf = deLeaves.get(path);
        if (deLeaf === undefined) return [];
        const deForms = new Map(forms(deLeaf));
        return forms(enLeaf).map(([form, enText]) => ({ label: form ? `${path}.${form}` : path, form, enText, deText: deForms.get(form) }));
    });
}

// Words spelled the same in German; a de leaf may equal en only if every word outside {placeholders} is listed.
const IDENTICAL_WORDS = new Set(["Anime", "April", "August", "Comic", "Comics", "Community", "Cover", "Hoard", "ISBN", "ISO", "Library", "Name", "November", "Open", "px", "Season", "September", "Status", "Studio", "Studios", "TMDB", "Trailer", "Vine", "Watchlist"]);

function isAllowedIdentical(text: string): boolean {
    return text.replace(/\{\w+\}/g, " ").split(/[^\p{L}]+/u).filter(Boolean).every((w) => IDENTICAL_WORDS.has(w));
}

describe("i18n", () => {
    afterEach(() => setLanguage("en"));

    it("falls back from region to language to English", () => {
        setLanguage("de-AT");
        expect(t("common.cancel")).toBe("Abbrechen");
        setLanguage("fr");
        expect(t("common.cancel")).toBe("Cancel");
        setLanguage("");
        expect(t("common.cancel")).toBe("Cancel");
    });

    it("falls back to the en text for a key the de dictionary lacks (bilingual-ui R2)", async () => {
        vi.resetModules();
        vi.doMock("./de", () => ({ default: { common: { cancel: "Abbrechen" } } }));
        try {
            const fresh = await import("./index");
            fresh.setLanguage("de");
            expect(fresh.t("common.cancel")).toBe("Abbrechen");
            expect(fresh.t("app.commands.openPanel")).toBe(en.app.commands.openPanel);
        } finally {
            vi.doUnmock("./de");
            vi.resetModules();
        }
    });

    it("interpolates and keeps unknown placeholders visible", () => {
        setLanguage("en");
        expect(t("notices.manager.invalidYaml", { file: "A.md" })).toBe(en.notices.manager.invalidYaml.replace("{file}", "A.md"));
        expect(t("notices.manager.invalidYaml")).toBe(en.notices.manager.invalidYaml);
    });

    it("never throws: a missing key returns the key", () => {
        expect(t("nope.nothing" as never)).toBe("nope.nothing");
    });

    it("every en leaf exists in de with the same shape, and vice versa", () => {
        const problems: string[] = [];
        for (const [path, enLeaf] of enLeaves) {
            const deLeaf = deLeaves.get(path);
            if (deLeaf === undefined) problems.push(`${path} (missing in de)`);
            else if (typeof enLeaf === "string" !== (typeof deLeaf === "string")) problems.push(`${path} (shape differs)`);
        }
        for (const path of deLeaves.keys()) if (!enLeaves.has(path)) problems.push(`${path} (missing in en)`);
        expect(problems).toEqual([]);
    });

    it("placeholders match between en and de", () => {
        const bad = formPairs().flatMap(({ label, form, enText, deText }) => {
            if (deText === undefined) return form === "zero" ? [] : [`${label} (form missing)`];
            return placeholders(enText) === placeholders(deText) ? [] : [`${label}: {${placeholders(enText)}} vs {${placeholders(deText)}}`];
        });
        expect(bad).toEqual([]);
    });

    it("de leaves differ from en unless allowlisted", () => {
        const same = formPairs()
            .filter(({ enText, deText }) => deText === enText && !isAllowedIdentical(enText))
            .map(({ label, enText }) => `${label}: ${enText}`);
        expect(same).toEqual([]);
    });
});
