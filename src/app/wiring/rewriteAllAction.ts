import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { rewriteAllNotes } from "../../modules/watchlist/services/rewriteAll";
import type { WatchlistWrite } from "../../modules/watchlist/services/WatchlistWriter";
import type { WatchlistRead } from "../../modules/watchlist/services/WatchlistReader";
import { t } from "../../shared/i18n";
import { showNothingToRewrite, showRewriteProgress, showRewriteResult } from "../notices";

/**
 * One run: confirm with the number of notes, rewrite them with a progress notice, then the result notice. The notes
 * are rewritten as a bulk run: a failed note shows no notice of its own, the result notice names it.
 */
async function run(app: App, entries: Pick<WatchlistRead, "list">, writer: Pick<WatchlistWrite, "rewrite">, unloaded: () => boolean): Promise<void> {
    const count = entries.list().length;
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
    try {
        const result = await rewriteAllNotes(() => entries.list().map((e) => e.id), (id) => writer.rewrite(id, { bulk: true }), (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) showRewriteResult(result);
    } finally {
        progress.close();
    }
}

export interface RewriteAllAction {
    start(): void;
    /** The plugin unloads: a run stops after the note in flight and closes its notice; no run starts any more. */
    stop(): void;
}

/**
 * The settings button "Rewrite properties". A click while a run is on (its question included) does nothing, so
 * there is never a second run.
 */
export function rewriteAllAction(app: App, entries: Pick<WatchlistRead, "list">, writer: Pick<WatchlistWrite, "rewrite">): RewriteAllAction {
    let active = false;
    let unloaded = false;
    return {
        start: () => {
            if (active || unloaded) return;
            active = true;
            run(app, entries, writer, () => unloaded)
                .catch((error: unknown) => console.error("[Hoard] could not rewrite all notes", error))
                .finally(() => {
                    active = false;
                });
        },
        stop: () => {
            unloaded = true;
        },
    };
}
