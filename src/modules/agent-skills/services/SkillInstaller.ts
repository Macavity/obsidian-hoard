import { installedVersion, overallState, skillState, type SkillState } from "../domain/skillState";
import { resolveTarget } from "../domain/targets";
import type { BundledSkill } from "./bundledSkills";

/** The slice of Obsidian's DataAdapter used; it reaches dot folders the Vault API hides. */
export interface SkillAdapter {
    exists(path: string): Promise<boolean>;
    mkdir(path: string): Promise<void>;
    read(path: string): Promise<string>;
    write(path: string, data: string): Promise<void>;
}

export interface TargetOutcome { target: string; ok: boolean; error?: string }

const REJECTED = { empty: "Folder is empty", absolute: "Folder must be relative to the vault", outside: "Folder must be inside the vault" } as const;
const STOPPED = "stopped";

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class SkillInstaller {
    constructor(
        private readonly adapter: SkillAdapter,
        private readonly skills: readonly BundledSkill[],
        private readonly version: string,
    ) {}

    /** Writes every bundled skill into each target; one target failing does not stop the others. */
    async install(targets: readonly string[], stopped: () => boolean = () => false): Promise<TargetOutcome[]> {
        const outcomes: TargetOutcome[] = [];
        for (const target of targets) outcomes.push(await this.installTarget(target, stopped));
        return outcomes;
    }

    /** Overall state over every skill in every valid target. */
    async state(targets: readonly string[]): Promise<SkillState> {
        const states: SkillState[] = [];
        for (const target of targets) {
            const resolved = resolveTarget(target);
            if (!resolved.ok) continue;
            for (const skill of this.skills) states.push(await this.skillStateAt(`${resolved.path}/${skill.name}`));
        }
        return overallState(states);
    }

    private async installTarget(target: string, stopped: () => boolean): Promise<TargetOutcome> {
        const resolved = resolveTarget(target);
        if (!resolved.ok) return { target, ok: false, error: REJECTED[resolved.reason] };
        try {
            for (const skill of this.skills) {
                for (const file of skill.files) {
                    if (stopped()) return { target: resolved.path, ok: false, error: STOPPED };
                    const path = `${resolved.path}/${skill.name}/${file.path}`;
                    await this.ensureFolder(path.slice(0, path.lastIndexOf("/")));
                    await this.adapter.write(path, file.content);
                }
            }
            return { target: resolved.path, ok: true };
        } catch (e) {
            return { target: resolved.path, ok: false, error: message(e) };
        }
    }

    private async ensureFolder(folder: string): Promise<void> {
        let path = "";
        for (const segment of folder.split("/")) {
            path = path ? `${path}/${segment}` : segment;
            if (!(await this.adapter.exists(path))) await this.adapter.mkdir(path);
        }
    }

    private async skillStateAt(folder: string): Promise<SkillState> {
        const file = `${folder}/SKILL.md`;
        if (!(await this.adapter.exists(file))) return "missing";
        try {
            return skillState(installedVersion(await this.adapter.read(file)) ?? "", this.version);
        } catch {
            return "outdated";
        }
    }
}
