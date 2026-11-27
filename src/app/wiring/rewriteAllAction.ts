import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { rewriteAllNotes } from "../../shared/services/rewriteAll";
import type { SaveResult, WriteOptions } from "../../shared/storage/EntryWriter";
import { t } from "../../shared/i18n";
import { showNothingToRewrite, showRewriteProgress, showRewriteResult } from "../notices";
import { type BulkAction, byId, oneRunAtATime } from "./bulkRun";

/** An owner as "Rewrite all note properties" sees it; the watchlist and the comics implement it in their wiring. */
export interface RewriteOwner {
    /** Every note, in order. */
    ids(): string[];
    rewrite(id: string, opts: WriteOptions): Promise<SaveResult>;
}

/**
 * One run: confirm with the number of notes of every owner, rewrite them with a progress notice, then the result
 * notice. The notes are rewritten as a bulk run: a failed note shows no notice of its own, the result notice names it.
 */
async function run(app: App, owners: readonly RewriteOwner[], unloaded: () => boolean): Promise<void> {
    const ownerOf = byId(owners);
    const count = ownerOf.size;
    if (count === 0) {
        showNothingToRewrite();
        return;
    }
    const yes = await confirmAction(app, {
        title: t("settings.maintenance.rewrite.confirmTitle"),
        body: t("settings.maintenance.rewrite.confirm", { count }),
        confirmLabel: t("settings.maintenance.rewrite.button"),
    });
    if (!yes || unloaded()) return;
    let cancelled = false;
    const progress = showRewriteProgress(() => (cancelled = true));
    const rewrite = (id: string): Promise<SaveResult> => ownerOf.get(id)?.rewrite(id, { bulk: true }) ?? Promise.resolve({ id, ok: false });
    try {
        const result = await rewriteAllNotes(() => [...ownerOf.keys()], rewrite, (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) showRewriteResult(result);
    } finally {
        progress.close();
    }
}

export type RewriteAllAction = BulkAction;

/** The settings button "Rewrite properties", over every owner; see `oneRunAtATime`. */
export function rewriteAllAction(app: App, owners: readonly RewriteOwner[]): RewriteAllAction {
    return oneRunAtATime((unloaded) => run(app, owners, unloaded), "[Hoard] could not rewrite all notes");
}
