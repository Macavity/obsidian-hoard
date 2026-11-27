import type { SettingDefinitionGroup, SettingDefinitionRender } from "obsidian";
import { t } from "../../../shared/i18n";
import type { RowContext } from "./rowContext";

/** What the maintenance group needs from the app; the settings module imports no other module. */
export interface MaintenanceActions {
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

/** Work on every note at once: fetching missing totals. */
export function maintenanceGroup(_ctx: RowContext, actions: MaintenanceActions): SettingDefinitionGroup {
    return {
        type: "group",
        heading: t("settings.heading.maintenance"),
        items: [missingTotalsRow(actions)],
    };
}
