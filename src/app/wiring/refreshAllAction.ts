import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { sourceKeyOf, type SourceKey } from "../../modules/watchlist/domain/sourceKey";
import { refreshAllTitles } from "../../modules/watchlist/services/refreshAll";
import type { SourceCache } from "../../modules/watchlist/services/SourceCache";
import type { SourceRefreshService } from "../../modules/watchlist/services/SourceRefreshService";
import type { WatchlistRead } from "../../modules/watchlist/services/WatchlistReader";
import { t } from "../../shared/i18n";
import { showNothingToRefresh, showRefreshProgress, showRefreshResult } from "../notices";

/** The question before a run: how many titles are asked, how many are skipped. */
function confirmText(count: number, skipped: number): string {
    const ask = t("settings.sources.refreshAll.confirm", { count });
    return skipped > 0 ? `${ask} ${t("settings.sources.refreshAll.confirmSkipped", { skipped })}` : ask;
}

/** One run: confirm, refresh every title with a progress notice, then the result notice. */
async function run(app: App, entries: Pick<WatchlistRead, "list">, refresh: Pick<SourceRefreshService, "refreshEntry">, cache: Pick<SourceCache, "prune">, unloaded: () => boolean): Promise<void> {
    const withId = entries.list().filter((e) => sourceKeyOf(e) !== null).length;
    if (withId === 0) {
        showNothingToRefresh();
        return;
    }
    const skipped = entries.list().length - withId;
    const yes = await confirmAction(app, {
        title: t("settings.sources.refreshAll.confirmTitle"),
        body: confirmText(withId, skipped),
        confirmLabel: t("settings.sources.refreshAll.button"),
    });
    if (!yes || unloaded()) return;
    let cancelled = false;
    const progress = showRefreshProgress(() => (cancelled = true));
    try {
        const keysInUse = (): ReadonlySet<SourceKey> => new Set(entries.list().flatMap((e) => sourceKeyOf(e) ?? []));
        const result = await refreshAllTitles(() => entries.list().map((e) => e.id), (id) => refresh.refreshEntry(id), keysInUse, (keep) => cache.prune(keep), (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) showRefreshResult(result);
    } finally {
        progress.close();
    }
}

export interface RefreshAllAction {
    start(): void;
    /** The plugin unloads: a run stops after the title in flight and closes its notice; no run starts any more. */
    stop(): void;
}

/**
 * The settings button "Refresh all titles". A click while a run is on (its question included) does nothing, so
 * there is never a second run.
 */
export function refreshAllAction(app: App, entries: Pick<WatchlistRead, "list">, refresh: Pick<SourceRefreshService, "refreshEntry">, cache: Pick<SourceCache, "prune">): RefreshAllAction {
    let active = false;
    let unloaded = false;
    return {
        start: () => {
            if (active || unloaded) return;
            active = true;
            run(app, entries, refresh, cache, () => unloaded)
                .catch((error: unknown) => console.error("[Hoard] could not refresh all titles", error))
                .finally(() => {
                    active = false;
                });
        },
        stop: () => {
            unloaded = true;
        },
    };
}
