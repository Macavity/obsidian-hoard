import { Notice } from "obsidian";
import { t, type TranslationKey } from "../shared/i18n";
import type { StorageNotice } from "../shared/storage/storageTypes";

/** Text key of each storage notice code and the name its detail fills in. */
const STORAGE_TEXT: Record<StorageNotice, { key: TranslationKey; param: string }> = {
    "invalid-yaml": { key: "notices.manager.invalidYaml", param: "file" },
    "target-exists": { key: "notices.manager.renameTargetExists", param: "target" },
    "edit-lost": { key: "notices.manager.editLost", param: "id" },
    "write-failed": { key: "notices.manager.writeFailed", param: "name" },
    "create-failed": { key: "notices.manager.createFailed", param: "name" },
    "config-unreadable": { key: "notices.manager.sharedConfigUnreadable", param: "file" },
};

/** The text of a storage notice code in the UI language. */
export function storageNoticeText(code: StorageNotice, detail = ""): string {
    const { key, param } = STORAGE_TEXT[code];
    return t(key, { [param]: detail });
}

/** The notice channel of the storage layer: code in, translated notice out. */
export function showStorageNotice(code: StorageNotice, detail?: string): void {
    new Notice(storageNoticeText(code, detail));
}

/** The notes could not be read at start; the details are in the console. */
export function showLoadFailed(): void {
    new Notice(t("notices.app.loadFailed"));
}

/** The device data file belongs to a newer plugin version; stays until dismissed, since nothing is saved meanwhile. */
export function showNewerLocalData(): void {
    new Notice(t("notices.app.newerLocalData"), 0);
}

/** The base has no folder filter, so its view may list notes outside the root. */
export function showBaseFilterMissing(basePath: string): void {
    new Notice(t("notices.app.baseFilterMissing", { file: basePath.slice(basePath.lastIndexOf("/") + 1) }));
}

/** "Refresh all titles" found no title with a source id. */
export function showNothingToRefresh(): void {
    new Notice(t("notices.refresh.nothing"));
}

export interface RefreshProgressNotice {
    update(done: number, total: number): void;
    close(): void;
}

/** The lasting notice of a running "Refresh all titles": the count so far and a Cancel button. */
export function showRefreshProgress(onCancel: () => void): RefreshProgressNotice {
    const label = createSpan({ cls: "hoard-refresh-progress__label" });
    const cancel = createEl("button", { text: t("common.cancel"), attr: { type: "button" } });
    cancel.addEventListener("click", () => {
        cancel.disabled = true;
        onCancel();
    });
    const notice = new Notice(createFragment((frag) => frag.append(label, " ", cancel)), 0);
    return {
        update: (done, total) => label.setText(t("notices.refresh.progress", { done, total })),
        close: () => notice.hide(),
    };
}

/** The end of "Refresh all titles": what was done and what was left. */
export function showRefreshResult({ refreshed, failed, skipped, cancelled }: { refreshed: number; failed: number; skipped: number; cancelled: boolean }): void {
    new Notice(t(cancelled ? "notices.refresh.cancelled" : "notices.refresh.done", { refreshed, failed, skipped }));
}
