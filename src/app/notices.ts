import { Notice } from "obsidian";
import type { TargetOutcome } from "../modules/agent-skills/services/SkillInstaller";
import { t, type TranslationKey } from "../shared/i18n";
import { failedNotes } from "../shared/i18n/failedNotes";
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

export interface ProgressNotice {
    update(done: number, total: number): void;
    close(): void;
}

/** A lasting notice of a running batch: the count so far from `key` and a Cancel button. */
function progressNotice(key: TranslationKey, onCancel: () => void): ProgressNotice {
    const label = createSpan({ cls: "hoard-progress-notice__label" });
    const cancel = createEl("button", { text: t("common.cancel"), attr: { type: "button" } });
    cancel.addEventListener("click", () => {
        cancel.disabled = true;
        onCancel();
    });
    const notice = new Notice(createFragment((frag) => frag.append(label, " ", cancel)), 0);
    return {
        update: (done, total) => label.setText(t(key, { done, total })),
        close: () => notice.hide(),
    };
}

/** "Fetch missing totals" found no title with a source id that lacks them. */
export function showNothingMissing(): void {
    new Notice(t("notices.missingTotals.nothing"));
}

/** The lasting notice of a running "Refresh all titles". */
export function showRefreshProgress(onCancel: () => void): ProgressNotice {
    return progressNotice("notices.refresh.progress", onCancel);
}

/** The end of "Refresh all titles": what was done and what was left. */
export function showRefreshResult({ refreshed, failed, skipped, cancelled }: { refreshed: number; failed: number; skipped: number; cancelled: boolean }): void {
    new Notice(t(cancelled ? "notices.refresh.cancelled" : "notices.refresh.done", { refreshed, failed, skipped }));
}

/** The end of "Install Hoard agent skills": one line per target, saying whether it was written. */
export function showSkillsInstalled(outcomes: readonly TargetOutcome[]): void {
    const lines = outcomes.map((o) => (o.ok ? t("notices.skills.ok", { target: o.target }) : t("notices.skills.failed", { target: o.target, error: o.error ?? "" })));
    new Notice([t("notices.skills.title"), ...lines].join("\n"));
}

/** "Rewrite all note properties" found no note. */
export function showNothingToRewrite(): void {
    new Notice(t("notices.rewrite.nothing"));
}

/** The lasting notice of a running "Rewrite all note properties". */
export function showRewriteProgress(onCancel: () => void): ProgressNotice {
    return progressNotice("notices.rewrite.progress", onCancel);
}

/** The end of "Rewrite all note properties": how many were written and how many failed, naming the failed notes. */
export function showRewriteResult({ done, failed, failedIds, cancelled }: { done: number; failed: number; failedIds: readonly string[]; cancelled: boolean }): void {
    const params = { rewritten: done, failed };
    if (failedIds.length === 0) new Notice(t(cancelled ? "notices.rewrite.cancelled" : "notices.rewrite.done", params));
    else new Notice(t(cancelled ? "notices.rewrite.cancelledFailed" : "notices.rewrite.doneFailed", { ...params, names: failedNotes(failedIds) }));
}
