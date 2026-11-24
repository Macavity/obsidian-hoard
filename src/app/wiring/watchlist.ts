import type { FileManager, MetadataCache, Plugin, Vault, Workspace } from "obsidian";
import { Platform, stringifyYaml } from "obsidian";
import { type WatchlistRead, WatchlistReader } from "../../modules/watchlist/services/WatchlistReader";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { type TabSettingsRead, type WatchlistOpeners, WatchlistTab } from "../../modules/watchlist/ui/WatchlistTab";
import { t } from "../../shared/i18n";
import { emitDataChanged } from "../../shared/services/changeSignal";
import type { Notify } from "../../shared/storage/storageTypes";
import { HOARD_ICON, HOARD_VIEW_TYPE, HoardView, openHoardView } from "../HoardView";
import type { SettingsWiring } from "./settings";

export interface WatchlistWiring {
    reader: WatchlistReader;
    writer: WatchlistWriter;
}

export type WatchlistHost = Pick<Plugin, "register"> & {
    app: { vault: Vault; metadataCache: MetadataCache; fileManager: FileManager };
};

/**
 * Builds the watchlist reader and writer on the layout of the settings wiring and starts them; call once the
 * workspace layout is ready. Changes go out as the app-wide change signal, a root that moves to a synced base
 * makes the reader read again, and the first note write creates the base file.
 */
export function wireWatchlist(plugin: WatchlistHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): WatchlistWiring {
    const { vault, metadataCache, fileManager } = plugin.app;
    const reader = new WatchlistReader(vault, metadataCache, settings.layout);
    const writer = new WatchlistWriter(vault, fileManager, settings.layout, reader, { stringify: stringifyYaml }, notify, () => settings.store.ensureBase());
    plugin.register(reader.onChange(emitDataChanged));
    plugin.register(settings.onRootChanged(() => reader.rescan()));
    plugin.register(() => reader.stop());
    plugin.register(() => writer.stop());
    reader.start();
    writer.start();
    return { reader, writer };
}

/**
 * Where a card and "+" lead. Placeholders until the detail view, the edit form and the add form exist;
 * those tasks replace the bodies, the signatures stay.
 */
export function watchlistOpeners(): WatchlistOpeners {
    return {
        openDetail: (_id: string) => undefined,
        openEdit: (_id: string) => undefined,
        openAdd: () => undefined,
    };
}

export type ViewHost = Pick<Plugin, "registerView" | "addRibbonIcon" | "addCommand"> & { app: { workspace: Workspace } };

/**
 * Registers the Hoard view with the watchlist tab, the ribbon entry and the command "Open panel"; the host
 * removes them on unload. Both entries bring an open view to the front instead of opening a second one.
 */
export function registerWatchlistView(plugin: ViewHost, entries: WatchlistRead, settings: TabSettingsRead, openers: WatchlistOpeners): void {
    const isPhone = (): boolean => Platform.isPhone;
    plugin.registerView(HOARD_VIEW_TYPE, (leaf) => new HoardView(leaf, (host) => new WatchlistTab(host, entries, settings, openers, isPhone)));
    const open = (): void => {
        openHoardView(plugin.app.workspace).catch((error: unknown) => console.error("[Hoard] could not open the view", error));
    };
    plugin.addRibbonIcon(HOARD_ICON, t("app.ribbon"), open);
    plugin.addCommand({ id: "open-panel", name: t("app.commands.openPanel"), callback: open });
}
