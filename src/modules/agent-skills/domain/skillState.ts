export type SkillState = "missing" | "current" | "outdated";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const METADATA_BLOCK = /^metadata:[ \t]*\r?\n((?:[ \t]+.*(?:\r?\n|$))*)/m;
const VERSION_LINE = /^[ \t]+version:[ \t]*(.*?)[ \t]*$/m;

/** `metadata.version` from the YAML frontmatter of a SKILL.md; undefined when absent. */
export function installedVersion(skillMd: string): string | undefined {
    const head = FRONTMATTER.exec(skillMd)?.[1];
    const block = head === undefined ? undefined : METADATA_BLOCK.exec(head)?.[1];
    const raw = block === undefined ? undefined : VERSION_LINE.exec(block)?.[1];
    const value = raw?.replace(/^(["'])(.*)\1$/, "$2");
    return value || undefined;
}

/** `installed` undefined means not installed; any other version, even an unreadable one (""), is outdated. */
export function skillState(installed: string | undefined, bundled: string): SkillState {
    if (installed === undefined) return "missing";
    return installed === bundled ? "current" : "outdated";
}

export function overallState(states: readonly SkillState[]): SkillState {
    if (states.includes("outdated")) return "outdated";
    return states.includes("current") ? "current" : "missing";
}
