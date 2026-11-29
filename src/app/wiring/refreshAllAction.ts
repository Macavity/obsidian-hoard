import type { App } from "obsidian";
import { confirmAction } from "../../design-system/ConfirmModal";
import { type EntryGap, gapIds, gapsIn } from "../../shared/domain/gaps";
import { diffGaps } from "../../shared/services/gapsDiff";
import { type EntryRefreshOutcome, type RefreshAllResult, refreshAllTitles } from "../../shared/services/refreshAll";
import { t } from "../../shared/i18n";
import { showGapsResult, showNothingMissing, showNothingToRefresh, showRefreshProgress, showRefreshResult } from "../notices";
import { type BulkAction, byId, oneRunAtATime } from "./bulkRun";

/** An owner as the bulk runs see it; the watchlist, the comics and the books implement it in their wiring. */
export interface RefreshOwner {
    /** Every entry, in order. */
    ids(): string[];
    /** The entries that have a source id, which are the ones asked about. */
    idsWithSource(): string[];
    /** What the entries with a source id still miss from their sources, by the cache's last checks. */
    gaps(): EntryGap[];
    refreshEntry(id: string): Promise<EntryRefreshOutcome>;
    /** After a complete run: drops the cached data of titles no longer in use. */
    prune(): Promise<void>;
}

/** The question before a run: how many titles are asked, how many are skipped. */
function confirmText(count: number, skipped: number): string {
    const ask = t("settings.sources.refreshAll.confirm", { count });
    return skipped > 0 ? `${ask} ${t("settings.sources.refreshAll.confirmSkipped", { skipped })}` : ask;
}

/** Which titles a run asks about, how it asks, how it reports, and whether it prunes the cache afterwards. */
interface RunSpec {
    /** The ids one owner walks through; entries without a source id count as skipped. */
    ids(owner: RefreshOwner): string[];
    /** How many of them are only walked, not asked (no source id). */
    skipped(owner: RefreshOwner): number;
    nothing(): void;
    /** Called right before the run, so it can note the state before; the returned function reports the result. */
    report(owners: readonly RefreshOwner[], ids: readonly string[]): (result: RefreshAllResult) => void;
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
    report: () => showRefreshResult,
    question: (count, skipped) => ({
        title: t("settings.sources.refreshAll.confirmTitle"),
        body: confirmText(count, skipped),
        confirmLabel: t("settings.sources.refreshAll.button"),
    }),
    prune: true,
};

const allGaps = (owners: readonly RefreshOwner[]): EntryGap[] => owners.flatMap((o) => o.gaps());

/**
 * A run over the titles with gaps the sources may still fill, no pruning; `only` narrows it to those ids. The result
 * counts gaps, not answers: the gaps of the asked ids before the run against the gaps after it.
 */
function fillSpec(only?: readonly string[]): RunSpec {
    const wanted = only ? new Set(only) : undefined;
    return {
        ids: (o) => gapIds(gapsIn(o.gaps(), "fillable")).filter((id) => !wanted || wanted.has(id)),
        skipped: () => 0,
        nothing: showNothingMissing,
        report: (owners, ids) => {
            const before = allGaps(owners);
            return (result) => showGapsResult(diffGaps(before, allGaps(owners), ids), result);
        },
        question: (count) => ({
            title: t("settings.maintenance.missingTotals.confirmTitle"),
            body: t("settings.maintenance.missingTotals.confirm", { count }),
            confirmLabel: t("settings.maintenance.missingTotals.button"),
        }),
        prune: false,
    };
}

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
        const report = spec.report(owners, walked);
        const result = await refreshAllTitles(() => all.ids, (id) => all.refreshEntry(id), () => all.prune(), (done, total) => progress.update(done, total), () => cancelled || unloaded());
        if (!unloaded()) report(result);
    } finally {
        progress.close();
    }
}

export type RefreshAllAction = BulkAction;

/** The settings button "Refresh all titles", over every owner; see `oneRunAtATime`. */
export function refreshAllAction(app: App, owners: readonly RefreshOwner[]): RefreshAllAction {
    return oneRunAtATime((unloaded) => run(app, owners, refreshAllSpec, unloaded), "[Hoard] could not refresh all titles");
}

/** The maintenance button "Fetch missing source data": the fillable gaps of every owner in one run. */
export function fillGapsAction(app: App, owners: readonly RefreshOwner[]): BulkAction {
    return oneRunAtATime((unloaded) => run(app, owners, fillSpec(), unloaded), "[Hoard] could not fetch missing data");
}

/** One owner's run for its tab: `start` fills all its fillable gaps, `startFor` only those of `ids`; one run at a time. */
export function ownerFillAction(app: App, owner: RefreshOwner): BulkAction & { startFor(ids: readonly string[]): void } {
    const action = oneRunAtATime((unloaded, only?: readonly string[]) => run(app, [owner], fillSpec(only), unloaded), "[Hoard] could not fetch missing data");
    return { start: () => action.start(), startFor: (ids) => action.start(ids), stop: () => action.stop() };
}
