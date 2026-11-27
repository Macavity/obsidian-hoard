export const DEFAULT_TARGETS = [".agents/skills", ".claude/skills"] as const;
export const TARGETS_KEY = "agentSkillTargets";

export type TargetError = "empty" | "absolute" | "outside";
export type TargetResult = { ok: true; path: string } | { ok: false; reason: TargetError };

/** A folded path that still names a place outside the vault: a home folder, or a drive or stream (no folder name holds a colon on Windows). */
const isAbsolute = (parts: readonly string[]): boolean => parts[0] === "~" || parts.some((p) => p.includes(":"));

/** Folds `.`, `..` and empty segments; undefined when a `..` climbs above the start. */
function fold(segments: readonly string[]): string[] | undefined {
    const out: string[] = [];
    for (const s of segments) {
        if (s === "" || s === ".") continue;
        if (s !== "..") out.push(s);
        else if (out.pop() === undefined) return undefined;
    }
    return out;
}

/**
 * Turns free user text into a vault-relative folder (forward slashes, no trailing slash). Anything that
 * is absolute or would leave the vault, or name the vault root itself, is rejected: this guards every write.
 */
export function resolveTarget(input: string): TargetResult {
    const text = input.trim().replaceAll("\\", "/");
    if (text === "") return { ok: false, reason: "empty" };
    if (text.startsWith("/")) return { ok: false, reason: "absolute" };
    if (text.includes("\0")) return { ok: false, reason: "outside" };
    const parts = fold(text.split("/"));
    if (!parts?.length) return { ok: false, reason: "outside" };
    // judged on the folded path: what is written is the result, not the input
    return isAbsolute(parts) ? { ok: false, reason: "absolute" } : { ok: true, path: parts.join("/") };
}

/** LocalStore reader: the valid, normalized, unique targets of a stored list. */
export function readTargets(v: unknown): string[] | undefined {
    if (!Array.isArray(v)) return undefined;
    const paths = v.flatMap((t: unknown) => {
        const r = typeof t === "string" ? resolveTarget(t) : undefined;
        return r?.ok ? [r.path] : [];
    });
    return [...new Set(paths)];
}
