import type { ButtonComponent, SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** Mirrors the state of the installed agent skills; the settings module imports no other module. */
export type AgentSkillsStatus = "missing" | "current" | "outdated";

/** What the agents group needs from the app. */
export interface AgentActions {
    /** Opens the install dialog; resolves when it closed, so the row can refresh its status. */
    installSkills(): Promise<void>;
    skillsStatus(): Promise<AgentSkillsStatus>;
}

function installRow(actions: AgentActions): SettingDefinitionRender {
    return {
        name: t("settings.agents.install.name"),
        render: (setting) => {
            let button: ButtonComponent | undefined;
            const show = (status: AgentSkillsStatus): void => {
                setting.setDesc(`${t("settings.agents.install.desc")} ${t(`settings.agents.status.${status}`)}`);
                button?.setButtonText(t(status === "outdated" ? "settings.agents.install.update" : "settings.agents.install.button"));
            };
            const refresh = (): Promise<void> =>
                actions.skillsStatus().then(show, (e: unknown) => console.error("[Hoard] could not read the skills status", e));
            setting.addButton((b) => {
                button = b;
                b.onClick(() => void actions.installSkills().then(refresh));
            });
            show("missing");
            void refresh();
        },
    };
}

/** The agent skills: install or update them in the vault. */
export function agentsGroup(_ctx: RowContext, actions: AgentActions): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.agents"),
        items: [installRow(actions)],
    };
}
