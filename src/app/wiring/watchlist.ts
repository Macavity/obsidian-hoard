import type { FileManager, MetadataCache, Plugin, Vault } from "obsidian";
import { stringifyYaml } from "obsidian";
import { WatchlistReader } from "../../modules/watchlist/services/WatchlistReader";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { emitDataChanged } from "../../shared/services/changeSignal";
import type { Notify } from "../../shared/storage/storageTypes";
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
