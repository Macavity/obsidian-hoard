import { describe, expect, it } from "vitest";
import { VERSION_PLACEHOLDER, bundledSkills } from "./bundledSkills";

describe("bundledSkills", () => {
    it("ships hoard-migrate with its four files, stamped with the version", () => {
        const [skill, ...rest] = bundledSkills("1.2.3");
        expect(rest).toEqual([]);
        expect(skill?.name).toBe("hoard-migrate");
        expect(skill?.files.map((f) => f.path).sort()).toEqual([
            "SKILL.md", "references/known-sources.md", "references/note-format.md", "references/pitfalls.md",
        ]);
        const main = skill?.files.find((f) => f.path === "SKILL.md")?.content ?? "";
        expect(main).toContain('version: "1.2.3"');
        expect(skill?.files.some((f) => f.content.includes(VERSION_PLACEHOLDER))).toBe(false);
    });

    it("lists SKILL.md last, so an interrupted install never carries the new version stamp", () => {
        expect(bundledSkills("1.2.3")[0]?.files.at(-1)?.path).toBe("SKILL.md");
    });
});
