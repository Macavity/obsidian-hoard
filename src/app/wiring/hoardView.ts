import type { Plugin, Workspace } from "obsidian";
import type { ViewTab } from "../../design-system/ViewTabs";
import { t } from "../../shared/i18n";
import type { LocalStore } from "../../shared/storage/LocalStore";
import { HOARD_ICON, HOARD_VIEW_TYPE, HoardView, openHoardView } from "../HoardView";

export type ViewHost = Pick<Plugin, "registerView" | "addRibbonIcon" | "addCommand"> & { app: { workspace: Workspace } };

/**
 * Registers the Hoard view with a tab per owner, the ribbon entry and the commands "Open panel" and "Add title"; the
 * host removes them on unload. The tab open last is kept in `local`. Ribbon and "Open panel" bring an open view to the
 * front instead of opening a second one; "Add title" does the same, then runs `addTitle` (also when the view could not
 * be opened).
 */
export function registerHoardView(plugin: ViewHost, tabs: readonly ViewTab[], local: Pick<LocalStore, "get" | "set">, addTitle: () => void): void {
    plugin.registerView(HOARD_VIEW_TYPE, (leaf) => new HoardView(leaf, tabs, local));
    const show = (): Promise<void> =>
        openHoardView(plugin.app.workspace).catch((error: unknown) => console.error("[Hoard] could not open the view", error));
    const open = (): void => void show();
    plugin.addRibbonIcon(HOARD_ICON, t("app.ribbon"), open);
    plugin.addCommand({ id: "open-panel", name: t("app.commands.openPanel"), callback: open });
    plugin.addCommand({ id: "add-title", name: t("app.commands.addTitle"), callback: () => void show().then(() => addTitle()) });
}
