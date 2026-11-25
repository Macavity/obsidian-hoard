import type { SourceKey } from "../domain/sourceKey";
import type { EntryRefreshOutcome } from "./SourceRefreshService";

export interface RefreshAllResult {
    refreshed: number;
    failed: number;
    /** Entries without a source id. */
    skipped: number;
    cancelled: boolean;
}

/** One entry's refresh; an entry that throws counts as failed, so one bad note never ends the run. */
async function refreshOne(refreshEntry: (id: string) => Promise<EntryRefreshOutcome>, id: string): Promise<EntryRefreshOutcome> {
    try {
        return await refreshEntry(id);
    } catch (error) {
        console.error("[Hoard] could not refresh a title", error);
        return "failed";
    }
}

/**
 * Refreshes the entries one after the other. Cancelling is checked between entries, so the entry in flight
 * finishes. Cached data of titles no longer in use is pruned only after a complete run: a cancelled run has not
 * seen every entry.
 */
export async function refreshAllTitles(
    ids: () => string[],
    refreshEntry: (id: string) => Promise<EntryRefreshOutcome>,
    keysInUse: () => ReadonlySet<SourceKey>,
    prune: (keep: ReadonlySet<SourceKey>) => Promise<void>,
    onProgress: (done: number, total: number) => void,
    cancelled: () => boolean,
): Promise<RefreshAllResult> {
    const all = ids();
    const result: RefreshAllResult = { refreshed: 0, failed: 0, skipped: 0, cancelled: false };
    onProgress(0, all.length);
    for (const [index, id] of all.entries()) {
        if (cancelled()) {
            result.cancelled = true;
            return result;
        }
        const outcome = await refreshOne(refreshEntry, id);
        if (outcome === "done") result.refreshed++;
        else if (outcome === "noid") result.skipped++;
        else result.failed++;
        onProgress(index + 1, all.length);
    }
    try {
        await prune(keysInUse());
    } catch (error) {
        console.error("[Hoard] could not prune the source cache", error);
    }
    return result;
}
