import { posix } from "node:path";
import { describe, expect, it } from "vitest";
import { bundledSkills } from "./bundledSkills";

const [skill] = bundledSkills("0.0.0");
const files = skill?.files ?? [];
const paths = new Set(files.map((f) => f.path));
const links = (text: string): string[] => [...text.matchAll(/\]\(([^)#\s]+)/g)].map((m) => m[1] ?? "");

describe("hoard-migrate is self-contained", () => {
    it.each(files)("$path links only to bundled files", ({ path, content }) => {
        for (const link of links(content).filter((l) => !/^https?:/.test(l))) {
            expect(paths.has(posix.normalize(posix.join(posix.dirname(path), link)))).toBe(true);
        }
    });
    it.each(files)("$path does not point into the repository", ({ content }) => {
        expect(content).not.toMatch(/\bsrc\/|\bdocs\/|github\.com\/Macavity/);
    });
    it("SKILL.md carries the frontmatter and the seven steps in order", () => {
        const main = files.find((f) => f.path === "SKILL.md")?.content ?? "";
        expect(main).toMatch(/^---\nname: hoard-migrate\ndescription: .+\nmetadata:\n {2}version: "0\.0\.0"\n---\n/);
        const heads = [...main.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
        expect(heads).toEqual([
            "Rules",
            "1. Understand Hoard",
            "2. Explore the source",
            "3. Propose the mapping",
            "4. Trial run",
            "5. Migrate",
            "6. Report",
            "7. Clean up",
        ]);
        for (const ref of ["note-format", "pitfalls", "known-sources"]) expect(main).toContain(`references/${ref}.md`);
    });
    it("is found for every kind of entry Hoard holds: the description is what an agent matches a request against", () => {
        const description = /^description: (.+)$/m.exec(files.find((f) => f.path === "SKILL.md")?.content ?? "")?.[1] ?? "";
        for (const word of ["movie", "series", "anime", "comic", "manga", "book"]) expect(description.toLowerCase()).toContain(word);
    });
});
