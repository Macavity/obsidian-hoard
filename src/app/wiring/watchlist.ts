import type { App, FileManager, MetadataCache, Plugin, Vault, Workspace } from "obsidian";
import { Platform, stringifyYaml } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { AddWizardModal } from "../../modules/add/ui/AddWizardModal";
import type { SettingsRead } from "../../modules/settings/exports";
import type { SourceGateway } from "../../modules/watchlist/services/SourceGateway";
import type { SourceRefreshService } from "../../modules/watchlist/services/SourceRefreshService";
import { type WatchlistRead, WatchlistReader } from "../../modules/watchlist/services/WatchlistReader";
import { WatchlistWriter } from "../../modules/watchlist/services/WatchlistWriter";
import { type DetailActions, DetailModal } from "../../modules/watchlist/ui/DetailModal";
import { EditModal } from "../../modules/watchlist/ui/EditModal";
import { progressMount } from "../../modules/watchlist/ui/progressSection";
import { createWatchlistAddProvider } from "../../modules/watchlist/ui/watchlistAddProvider";
import { type WatchlistOpeners, WatchlistTab } from "../../modules/watchlist/ui/WatchlistTab";
import { toIsoDate } from "../../shared/domain/date";
import { t } from "../../shared/i18n";
import { noteFile } from "../../shared/storage/noteWrite";
import type { Notify } from "../../shared/storage/storageTypes";
import type { VaultLayout } from "../../shared/storage/VaultLayout";
import { HOARD_ICON, HOARD_VIEW_TYPE, HoardView, openHoardView } from "../HoardView";
import type { StoredSeasonFolds } from "./seasonFolds";
import type { SettingsWiring } from "./settings";

export interface WatchlistWiring {
    reader: WatchlistReader;
    writer: WatchlistWriter;
}

export type WatchlistHost = Pick<Plugin, "register"> & {
    app: { vault: Vault; metadataCache: MetadataCache; fileManager: FileManager };
};

/**
 * Builds the watchlist reader and writer on the layout of the settings wiring and starts the writer; the caller
 * starts the reader (`reader.start()`) once the workspace layout is ready, so a failed read leaves the wiring usable. A root that moves to a synced base
 * makes the reader read again, and the first note write creates the base file.
 */
export function wireWatchlist(plugin: WatchlistHost, settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">, notify: Notify): WatchlistWiring {
    const { vault, metadataCache, fileManager } = plugin.app;
    const reader = new WatchlistReader(vault, metadataCache, settings.layout);
    const writer = new WatchlistWriter(vault, fileManager, settings.layout, reader, { stringify: stringifyYaml }, notify, () => settings.store.ensureBase());
    plugin.register(settings.onRootChanged(() => reader.rescan()));
    plugin.register(() => reader.stop());
    plugin.register(() => writer.stop());
    writer.start();
    return { reader, writer };
}

const isPhone = (): boolean => Platform.isPhone;

/** Opens the note of `id` in the active tab; false when it is gone. */
function openNote(app: Pick<App, "vault" | "workspace">, layout: () => VaultLayout, id: string): boolean {
    const file = noteFile(app.vault, layout().pathOf(id));
    if (!file) return false;
    app.workspace
        .getLeaf(false)
        .openFile(file)
        .catch((e: unknown) => console.error("[Hoard] could not open the note", e));
    return true;
}

/** What adding a title needs from the sources wiring. */
export interface AddSources {
    gateway: Pick<SourceGateway, "search" | "details" | "resolveLink">;
    refresh: Pick<SourceRefreshService, "adopt">;
}

/**
 * Where a card, "+" and the command "Add title" lead: the detail view of the entry, with its progress section and the
 * collapsed seasons kept on the device, and the edit form, from the card menu and the detail view alike; a new id
 * from the edit form takes the collapsed seasons along. "+" and the command open the add dialog; the detail view of
 * a title opens once it is added.
 */
export function watchlistOpeners(
    app: App,
    watchlist: WatchlistWiring,
    settings: SettingsRead,
    layout: () => VaultLayout,
    folds: StoredSeasonFolds,
    sources: AddSources,
): WatchlistOpeners {
    const openEdit = (id: string): void => {
        new EditModal(app, id, watchlist.reader, watchlist.writer, isPhone, (from, to) => folds.renamed(from, to)).open();
    };
    const actions: DetailActions = {
        openEdit,
        openNote: (id) => openNote(app, layout, id),
        confirmRemove: (name) =>
            confirmAction(app, { title: t("detail.removeConfirm.title"), body: t("detail.removeConfirm.body", { name }), confirmLabel: t("detail.removeConfirm.button") }),
        renamed: (from, to) => folds.renamed(from, to),
        removed: (id) => folds.removed(id),
    };
    const mountProgress = progressMount(watchlist.reader, watchlist.writer, settings, folds, () => toIsoDate(new Date()));
    const openDetail = (id: string): void => {
        const entry = watchlist.reader.get(id);
        if (entry) new DetailModal(app, entry, watchlist.reader, watchlist.writer, settings, actions, isPhone, mountProgress).open();
    };
    const provider = createWatchlistAddProvider(sources.gateway, watchlist.reader, watchlist.writer, sources.refresh, settings, isPhone);
    return {
        openDetail,
        openEdit,
        openAdd: () => new AddWizardModal(app, [provider], { onAdded: (done) => openDetail(done.id) }, isPhone).open(),
    };
}

export type ViewHost = Pick<Plugin, "registerView" | "addRibbonIcon" | "addCommand"> & { app: { workspace: Workspace } };

/**
 * Registers the Hoard view with the watchlist tab, the ribbon entry and the commands "Open panel" and "Add title";
 * the host removes them on unload. Ribbon and "Open panel" bring an open view to the front instead of opening a
 * second one; "Add title" opens the add dialog.
 */
export function registerWatchlistView(plugin: ViewHost, entries: WatchlistRead, settings: SettingsRead, openers: WatchlistOpeners): void {
    plugin.registerView(HOARD_VIEW_TYPE, (leaf) => new HoardView(leaf, (host) => new WatchlistTab(host, entries, settings, openers, isPhone)));
    const open = (): void => {
        openHoardView(plugin.app.workspace).catch((error: unknown) => console.error("[Hoard] could not open the view", error));
    };
    plugin.addRibbonIcon(HOARD_ICON, t("app.ribbon"), open);
    plugin.addCommand({ id: "open-panel", name: t("app.commands.openPanel"), callback: open });
    plugin.addCommand({ id: "add-title", name: t("app.commands.addTitle"), callback: () => openers.openAdd() });
}
