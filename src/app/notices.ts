import type { RootMoveResult } from "./wiring/rootMove";
import { Notice } from "obsidian";
import type { TargetOutcome } from "../modules/agent-skills/services/SkillInstaller";
import { t, type TranslationKey } from "../shared/i18n";
import type { GapsOutcome } from "../shared/services/gapsDiff";
import type { RefreshAllResult } from "../shared/services/refreshAll";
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

/** A gaps run found no title with data the sources could still fill. */
export function showNothingMissing(): void {
    new Notice(t("notices.gaps.nothing"));
}

/** The lasting notice of a running "Refresh all titles". */
export function showRefreshProgress(onCancel: () => void): ProgressNotice {
    return progressNotice("notices.refresh.progress", onCancel);
}

/** Failed titles named in full; the rest are only counted. */
const NAMED_FAILURES = 5;

/**
 * The summary line, then one line per failed title (type folder and name, so a film and a series of one name differ; and the reason), the first five, then "… and N more". With
 * failures it stays until dismissed, so the list can be read.
 */
function showWithFailures(summary: string, failures: RefreshAllResult["failures"]): void {
    const lines = failures.slice(0, NAMED_FAILURES).map(({ id, reason }) => t("notices.refresh.failure", { name: id, reason: t(`notices.refresh.reason.${reason}`) }));
    if (failures.length > NAMED_FAILURES) lines.push(t("common.andMore", { count: failures.length - NAMED_FAILURES }));
    new Notice([summary, ...lines].join("\n"), failures.length > 0 ? 0 : undefined);
}

/** The end of "Refresh all titles": what was done, what was left, and why each failed title failed. */
export function showRefreshResult({ refreshed, failures, skipped, cancelled }: RefreshAllResult): void {
    const summary = t(cancelled ? "notices.refresh.cancelled" : "notices.refresh.done", { refreshed, failed: failures.length, skipped });
    showWithFailures(summary, failures);
}

/**
 * The end of a gaps run, counted by gap: how many were filled, how many need another source (then a pointer to ⓘ),
 * how many are still open, and why each failed title failed.
 */
export function showGapsResult({ filled, elsewhere, open }: GapsOutcome, { failures, cancelled }: RefreshAllResult): void {
    const parts = [t("notices.gaps.filled", { count: filled })];
    if (elsewhere > 0) parts.push(t("notices.gaps.elsewhere", { count: elsewhere }));
    if (open > 0) parts.push(t("notices.gaps.open", { count: open }));
    if (failures.length > 0) parts.push(t("notices.gaps.failed", { count: failures.length }));
    const summary = t(cancelled ? "notices.gaps.cancelled" : "notices.gaps.done", { parts: parts.join(", ") });
    showWithFailures(elsewhere > 0 ? `${summary}. ${t("notices.gaps.details")}` : summary, failures);
}

/** The end of "Install Hoard agent skills": one line per target, saying whether it was written. */
export function showSkillsInstalled(outcomes: readonly TargetOutcome[]): void {
    const lines = outcomes.map((o) => (o.ok ? t("notices.skills.ok", { target: o.target }) : t("notices.skills.failed", { target: o.target, error: o.error ?? "" })));
    new Notice([t("notices.skills.title"), ...lines].join("\n"));
}

/** The outcome of a root folder move; a stopped move names the folders that already moved. */
export function showRootMoveResult(result: RootMoveResult): void {
    if (result.ok) {
        new Notice(t("notices.root.moved", { root: result.root || "/" }));
        return;
    }
    const text = t(`notices.root.${result.reason}`);
    new Notice(result.reason === "failed" && result.moved.length > 0 ? `${text} ${t("notices.root.partly", { moved: result.moved.join(", ") })}` : text);
}
