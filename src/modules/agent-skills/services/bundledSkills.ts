import skillMain from "../../../../skills/hoard-migrate/SKILL.md";
import knownSources from "../../../../skills/hoard-migrate/references/known-sources.md";
import noteFormat from "../../../../skills/hoard-migrate/references/note-format.md";
import pitfalls from "../../../../skills/hoard-migrate/references/pitfalls.md";

/** One file of a skill; `path` is relative to the skill folder, with forward slashes. */
export interface SkillFile {
    path: string;
    content: string;
}

export interface BundledSkill {
    name: string;
    files: SkillFile[];
}

export const VERSION_PLACEHOLDER = "{{hoard-version}}";

const SKILLS: BundledSkill[] = [
    {
        name: "hoard-migrate",
        files: [
            { path: "SKILL.md", content: skillMain },
            { path: "references/note-format.md", content: noteFormat },
            { path: "references/pitfalls.md", content: pitfalls },
            { path: "references/known-sources.md", content: knownSources },
        ],
    },
];

/** The skills Hoard ships, with the plugin version stamped into every file. */
export function bundledSkills(version: string): BundledSkill[] {
    return SKILLS.map((skill) => ({
        name: skill.name,
        files: skill.files.map((f) => ({ path: f.path, content: f.content.split(VERSION_PLACEHOLDER).join(version) })),
    }));
}
