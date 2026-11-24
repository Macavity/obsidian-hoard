import type { Plugin } from "obsidian";
import { emitDataChanged } from "../../shared/services/changeSignal";
import { WatchlistReader } from "../../modules/watchlist/services/WatchlistReader";

/**
 * Builds the watchlist reader and starts it; it reads once the workspace layout is ready.
 * Its changes go out as the app-wide change signal. A failed start is logged and handed to `onLoadFailed`
 * once (the caller shows the notice); the plugin stays usable.
 */
export function wireWatchlist(plugin: Plugin, onLoadFailed: (error: unknown) => void): WatchlistReader {
    const { vault, metadataCache, workspace } = plugin.app;
    const reader = new WatchlistReader(vault, metadataCache, workspace);
    plugin.register(reader.onChange(emitDataChanged));
    plugin.register(() => reader.stop());
    reader.start().catch((error: unknown) => {
        console.error("[Hoard] could not read the watchlist notes", error);
        onLoadFailed(error);
    });
    return reader;
}
