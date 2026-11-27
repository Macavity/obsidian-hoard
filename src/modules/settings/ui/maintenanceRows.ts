import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** What the maintenance group needs from the app; the settings module imports no other module. */
export interface MaintenanceActions {
    /** Asks, then rewrites the properties of every note; runs in the app, not in the settings. */
    rewriteAll(): void;
    /** Asks, then fetches what titles with a source id lack: seasons of series and anime, chapter total and volumes of comics. */
    fetchMissingTotals(): void;
}

function missingTotalsRow(actions: MaintenanceActions): SettingDefinitionRender {
    return {
        name: t("settings.maintenance.missingTotals.name"),
        render: (setting) => {
            setting.setDesc(t("settings.maintenance.missingTotals.desc"));
            setting.addButton((button) => button.setButtonText(t("settings.maintenance.missingTotals.button")).onClick(() => actions.fetchMissingTotals()));
        },
    };
}

function rewriteAllRow(actions: MaintenanceActions): SettingDefinitionRender {
    return {
        name: t("settings.maintenance.rewrite.name"),
        render: (setting) => {
            setting.setDesc(t("settings.maintenance.rewrite.desc"));
            setting.addButton((button) => button.setButtonText(t("settings.maintenance.rewrite.button")).onClick(() => actions.rewriteAll()));
        },
    };
}

/** Work on every note at once: fetching missing totals and the rewrite of all note properties. */
export function maintenanceGroup(_ctx: RowContext, actions: MaintenanceActions): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.maintenance"),
        items: [missingTotalsRow(actions), rewriteAllRow(actions)],
    };
}
