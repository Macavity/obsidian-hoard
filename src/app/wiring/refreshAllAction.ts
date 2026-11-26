import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { type EntryRefreshOutcome, refreshAllTitles } from "../../shared/services/refreshAll";
import { t } from "../../shared/i18n";
import { showNothingToRefresh, showRefreshProgress, showRefreshResult } from "../notices";
import { type BulkAction, byId, oneRunAtATime } from "./bulkRun";

/** An owner as "Refresh all titles" sees it; the watchlist and the comics implement it in their wiring. */
export interface RefreshOwner {
    /** Every entry, in order. */
    ids(): string[];
    /** The entries that have a source id, which are the ones asked about. */
    idsWithSource(): string[];
    refreshEntry(id: string): Promise<EntryRefreshOutcome>;
    /** After a complete run: drops the cached data of titles no longer in use. */
    prune(): Promise<void>;
}

/** The question before a run: how many titles are asked, how many are skipped. */
function confirmText(count: number, skipped: number): string {
    const ask = t("settings.sources.refreshAll.confirm", { count });
    return skipped > 0 ? `${ask} ${t("settings.sources.refreshAll.confirmSkipped", { skipped })}` : ask;
}

/** Every owner's entries in one run, each refreshed by its owner. */
function joined(owners: readonly RefreshOwner[]): { ids: string[]; refreshEntry(id: string): Promise<EntryRefreshOutcome>; prune(): Promise<void> } {
    const ownerOf = byId(owners);
    return {
        ids: [...ownerOf.keys()],
        refreshEntry: (id) => ownerOf.get(id)?.refreshEntry(id) ?? Promise.resolve("noid"),
        prune: async () => {
            await Promise.all(owners.map((o) => o.prune()));
        },
    };
}

/** One run: confirm, refresh every title of every owner with a progress notice, then the result notice. */
async function run(app: App, owners: readonly RefreshOwner[], unloaded: () => boolean): Promise<void> {
    const withId = owners.reduce((sum, o) => sum + o.idsWithSource().length, 0);
    if (withId === 0) {
        showNothingToRefresh();
        return;
    }
    const skipped = owners.reduce((sum, o) => sum + o.ids().length, 0) - withId;
    const yes = await confirmAction(app, {
        title: t("settings.sources.refreshAll.confirmTitle"),
        body: confirmText(withId, skipped),
        confirmLabel: t("settings.sources.refreshAll.button"),
    });
    if (!yes || unloaded()) return;
    let cancelled = false;
    const progress = showRefreshProgress(() => (cancelled = true));
    try {
        const all = joined(owners);
        const result = await refreshAllTitles(() => all.ids, (id) => all.refreshEntry(id), () => all.prune(), (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) showRefreshResult(result);
    } finally {
        progress.close();
    }
}

export type RefreshAllAction = BulkAction;

/** The settings button "Refresh all titles", over every owner; see `oneRunAtATime`. */
export function refreshAllAction(app: App, owners: readonly RefreshOwner[]): RefreshAllAction {
    return oneRunAtATime((unloaded) => run(app, owners, unloaded), "[Hoard] could not refresh all titles");
}
