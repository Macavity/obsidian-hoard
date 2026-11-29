import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { type EntryRefreshOutcome, type RefreshAllResult, refreshAllTitles } from "../../shared/services/refreshAll";
import { t } from "../../shared/i18n";
import { showMissingTotalsResult, showNothingMissing, showNothingToRefresh, showRefreshProgress, showRefreshResult } from "../notices";
import { type BulkAction, byId, oneRunAtATime } from "./bulkRun";

/** An owner as "Refresh all titles" sees it; the watchlist, the comics and the books implement it in their wiring. */
export interface RefreshOwner {
    /** Every entry, in order. */
    ids(): string[];
    /** The entries that have a source id, which are the ones asked about. */
    idsWithSource(): string[];
    /** The entries with a source id that lack their seasons, or their chapter total. */
    idsMissingTotals(): string[];
    refreshEntry(id: string): Promise<EntryRefreshOutcome>;
    /** After a complete run: drops the cached data of titles no longer in use. */
    prune(): Promise<void>;
}

/** The question before a run: how many titles are asked, how many are skipped. */
function confirmText(count: number, skipped: number): string {
    const ask = t("settings.sources.refreshAll.confirm", { count });
    return skipped > 0 ? `${ask} ${t("settings.sources.refreshAll.confirmSkipped", { skipped })}` : ask;
}

/** Which titles a run asks about, how it asks, and whether it prunes the cache afterwards. */
interface RunSpec {
    /** The ids one owner walks through; entries without a source id count as skipped. */
    ids(owner: RefreshOwner): string[];
    /** How many of them are only walked, not asked (no source id). */
    skipped(owner: RefreshOwner): number;
    nothing(): void;
    result(result: RefreshAllResult): void;
    question(count: number, skipped: number): { title: string; body: string; confirmLabel: string };
    prune: boolean;
}

/** The ids of the owners in one run, each refreshed by its owner. */
function joined(owners: readonly RefreshOwner[], ids: string[], prune: boolean): { ids: string[]; refreshEntry(id: string): Promise<EntryRefreshOutcome>; prune(): Promise<void> } {
    const ownerOf = byId(owners);
    return {
        ids,
        refreshEntry: (id) => ownerOf.get(id)?.refreshEntry(id) ?? Promise.resolve("noid"),
        prune: async () => {
            if (prune) await Promise.all(owners.map((o) => o.prune()));
        },
    };
}

const refreshAllSpec: RunSpec = {
    ids: (o) => o.ids(),
    skipped: (o) => o.ids().length - o.idsWithSource().length,
    nothing: showNothingToRefresh,
    result: showRefreshResult,
    question: (count, skipped) => ({
        title: t("settings.sources.refreshAll.confirmTitle"),
        body: confirmText(count, skipped),
        confirmLabel: t("settings.sources.refreshAll.button"),
    }),
    prune: true,
};

const missingTotalsSpec: RunSpec = {
    ids: (o) => o.idsMissingTotals(),
    skipped: () => 0,
    nothing: showNothingMissing,
    result: showMissingTotalsResult,
    question: (count) => ({
        title: t("settings.maintenance.missingTotals.confirmTitle"),
        body: t("settings.maintenance.missingTotals.confirm", { count }),
        confirmLabel: t("settings.maintenance.missingTotals.button"),
    }),
    prune: false,
};

/** One run: confirm, refresh the picked titles of every owner with a progress notice, then the result notice. */
async function run(app: App, owners: readonly RefreshOwner[], spec: RunSpec, unloaded: () => boolean): Promise<void> {
    const walked = owners.flatMap((o) => spec.ids(o));
    const asked = walked.length - owners.reduce((sum, o) => sum + spec.skipped(o), 0);
    if (asked === 0) {
        spec.nothing();
        return;
    }
    const yes = await confirmAction(app, spec.question(asked, walked.length - asked));
    if (!yes || unloaded()) return;
    let cancelled = false;
    const progress = showRefreshProgress(() => (cancelled = true));
    try {
        const all = joined(owners, walked, spec.prune);
        const result = await refreshAllTitles(() => all.ids, (id) => all.refreshEntry(id), () => all.prune(), (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) spec.result(result);
    } finally {
        progress.close();
    }
}

export type RefreshAllAction = BulkAction;

/** The settings button "Refresh all titles", over every owner; see `oneRunAtATime`. */
export function refreshAllAction(app: App, owners: readonly RefreshOwner[]): RefreshAllAction {
    return oneRunAtATime((unloaded) => run(app, owners, refreshAllSpec, unloaded), "[Hoard] could not refresh all titles");
}

/** The maintenance button "Fetch missing source data": only the titles that lack them, every owner in one run, no pruning. */
export function missingTotalsAction(app: App, owners: readonly RefreshOwner[]): BulkAction {
    return oneRunAtATime((unloaded) => run(app, owners, missingTotalsSpec, unloaded), "[Hoard] could not fetch missing totals");
}
