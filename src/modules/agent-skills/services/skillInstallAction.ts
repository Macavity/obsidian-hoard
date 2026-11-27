import type { SkillState } from "../domain/skillState";
import { readTargets, TARGETS_KEY } from "../domain/targets";
import type { TargetOutcome } from "./SkillInstaller";

export interface SkillInstall {
    /** Asks where to install, writes the skills and reports; a call while one runs does nothing. */
    install(): Promise<void>;
    /** `missing` until a target was stored, then the state of the skills in the stored targets. */
    status(): Promise<SkillState>;
    /** The plugin unloads: nothing starts any more and a running install stops after the file in flight. */
    stop(): void;
}

/** The slice of the device-local store this action keeps its targets in. */
export interface SkillStore {
    get<T>(key: string, read: (v: unknown) => T | undefined): T | undefined;
    set(key: string, value: unknown): Promise<void>;
}

/** The slice of the installer this action uses. */
export interface SkillWriter {
    install(targets: readonly string[], stopped: () => boolean): Promise<TargetOutcome[]>;
    state(targets: readonly string[]): Promise<SkillState>;
}

/** The "Install Hoard agent skills" action: dialog, install, remembered targets and the result report. */
export function skillInstallAction(
    installer: SkillWriter,
    store: SkillStore,
    choose: (preselected: readonly string[]) => Promise<readonly string[] | null>,
    onInstalled: (outcomes: readonly TargetOutcome[]) => void,
): SkillInstall {
    const stored = (): string[] => store.get(TARGETS_KEY, readTargets) ?? [];
    let active = false;
    let unloaded = false;

    async function run(): Promise<void> {
        const targets = await choose(stored());
        if (!targets || unloaded) return;
        const outcomes = await installer.install(targets, () => unloaded);
        if (unloaded) return;
        const written = outcomes.filter((o) => o.ok).map((o) => o.target);
        // the dialog shows every stored target, so what was written is the whole new selection
        if (written.length > 0) await store.set(TARGETS_KEY, written);
        onInstalled(outcomes);
    }

    return {
        install: async () => {
            if (active || unloaded) return;
            active = true;
            try {
                await run();
            } catch (error) {
                console.error("[Hoard] could not install the agent skills", error);
            } finally {
                active = false;
            }
        },
        status: async () => {
            const targets = stored();
            return targets.length === 0 ? "missing" : installer.state(targets);
        },
        stop: () => {
            unloaded = true;
        },
    };
}
