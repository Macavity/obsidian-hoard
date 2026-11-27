import type { App } from "obsidian";
import { bundledSkills } from "../services/bundledSkills";
import { SkillInstaller, type TargetOutcome } from "../services/SkillInstaller";
import { type SkillInstall, type SkillStore, skillInstallAction } from "../services/skillInstallAction";
import { chooseTargets } from "./InstallSkillsModal";

export interface SkillInstallOptions {
    app: App;
    store: SkillStore;
    version: string;
    onInstalled(outcomes: readonly TargetOutcome[]): void;
}

/** The skill install on the vault of `app`: the dialog asks, the vault adapter writes (it reaches dot folders). */
export function createSkillInstall(options: SkillInstallOptions): SkillInstall {
    const { app, store, version } = options;
    const installer = new SkillInstaller(app.vault.adapter, bundledSkills(version), version);
    return skillInstallAction(installer, store, (preselected) => chooseTargets(app, preselected), (outcomes) => options.onInstalled(outcomes));
}
