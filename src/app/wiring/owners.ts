import { type App, type FileManager, type MetadataCache, type Plugin, type Vault, stringifyYaml } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import type { EntryBase } from "../../shared/domain/entry";
import { t } from "../../shared/i18n";
import type { EntryReader, ReaderCache, ReaderVault } from "../../shared/services/EntryReader";
import type { EntryWriter, WriterEntries, WriterFileManager, WriterVault } from "../../shared/storage/EntryWriter";
import { noteFile } from "../../shared/storage/noteWrite";
import type { Notify, YamlIO } from "../../shared/storage/storageTypes";
import type { TypeFolder, VaultLayout } from "../../shared/storage/VaultLayout";
import type { SettingsWiring } from "./settings";

/** The slice of the plugin an owner's reader and writer are built on. */
export type OwnerHost = Pick<Plugin, "register"> & {
    app: { vault: Vault; metadataCache: MetadataCache; fileManager: FileManager };
};

/**
 * Builds an owner's reader and writer on the layout of the settings wiring, starts the writer and hands both to the
 * plugin's cleanups; a root that moves to a synced base makes the reader read again, and the first note write creates
 * the base file. The caller starts the reader (`reader.start()`) once the workspace layout is ready, so a failed read
 * leaves the owner usable.
 */
export function wireOwner<E extends EntryBase, R extends Pick<EntryReader<E, TypeFolder>, "rescan" | "stop"> & WriterEntries<E>, W extends EntryWriter<E>>(
    plugin: OwnerHost,
    settings: Pick<SettingsWiring, "layout" | "onRootChanged" | "store">,
    notify: Notify,
    classes: {
        Reader: new (vault: ReaderVault, metadataCache: ReaderCache, layout: () => VaultLayout) => R;
        Writer: new (
            vault: WriterVault,
            fileManager: WriterFileManager,
            layout: () => VaultLayout,
            entries: WriterEntries<E>,
            yaml: Pick<YamlIO, "stringify">,
            notify: Notify,
            ensureBase: () => Promise<void>,
        ) => W;
    },
): { reader: R; writer: W } {
    const { vault, metadataCache, fileManager } = plugin.app;
    const reader = new classes.Reader(vault, metadataCache, settings.layout);
    const writer = new classes.Writer(vault, fileManager, settings.layout, reader, { stringify: stringifyYaml }, notify, () => settings.store.ensureBase());
    plugin.register(settings.onRootChanged(() => reader.rescan()));
    plugin.register(() => reader.stop());
    plugin.register(() => writer.stop());
    writer.start();
    return { reader, writer };
}

/** The question before a selection is deleted, naming the `hidden` ones; true for yes. */
export function confirmBulkDelete(app: App, count: number, hidden: number): Promise<boolean> {
    return confirmAction(app, {
        title: t("list.select.delete"),
        body: hidden > 0 ? t("list.select.deleteConfirmHidden", { count, hidden }) : t("list.select.deleteConfirm", { count }),
        confirmLabel: t("list.select.deleteButton"),
    });
}

/** Opens the note of `id` in the active tab; false when it is gone. */
export function openNote(app: Pick<App, "vault" | "workspace">, layout: () => VaultLayout, id: string): boolean {
    const file = noteFile(app.vault, layout().pathOf(id));
    if (!file) return false;
    app.workspace
        .getLeaf(false)
        .openFile(file)
        .catch((e: unknown) => console.error("[Hoard] could not open the note", e));
    return true;
}
