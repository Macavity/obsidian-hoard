import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string): string => readFileSync(`skills/hoard-migrate/references/${f}`, "utf8");
const sections = (doc: string): Map<string, string> =>
    new Map(doc.split(/^## /m).slice(1).map((s) => [s.slice(0, s.indexOf("\n")).trim(), s]));

describe("known-sources.md", () => {
    const byName = sections(read("known-sources.md"));
    it("covers the five plugins and nothing else", () => {
        expect([...byName.keys()].sort()).toEqual(["Library", "Lorebase", "Media DB", "MediaVault", "WatchLog"]);
    });
    it.each(["Plugin id", "Data lives in", "Recognise it by", "Checked"])("gives '%s' for every plugin", (label) => {
        for (const body of byName.values()) expect(body).toMatch(new RegExp(`^- ${label}: \\S`, "m"));
    });
    it("holds hints, not mapping tables", () => {
        expect(read("known-sources.md")).not.toMatch(/^\|/m);
    });
});

describe("pitfalls.md", () => {
    it("names the pitfalls a migration must check", () => {
        expect([...sections(read("pitfalls.md")).keys()]).toEqual(expect.arrayContaining([
            "Rating scales", "Episode numbering", "Chapters and volumes", "Book ids and editions", "Pages and reading progress", "Links in lists", "Dates", "Data outside notes",
            "Media Hoard does not hold", "Secrets", "Duplicate names",
        ]));
    });
});
