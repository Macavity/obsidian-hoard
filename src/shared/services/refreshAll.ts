/**
 * Why the refresh of one entry failed: the sources know nothing (`notfound`), a source lacks its key (`nokey`), no
 * source answered (`failed`), the note could not be saved (`unsaved`), or the refresh threw (`error`).
 */
export type EntryFailure = "notfound" | "nokey" | "failed" | "unsaved" | "error";

/** What the refresh of one entry came to; `noid`: it has no source id and was not asked about. */
export type EntryRefreshOutcome = "done" | "noid" | EntryFailure;

export interface RefreshAllResult {
    refreshed: number;
    /** Each failed entry with its reason, in run order. */
    failures: { id: string; reason: EntryFailure }[];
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
        return "error";
    }
}

/**
 * Refreshes the entries one after the other. Cancelling is checked between entries, so the entry in flight
 * finishes. `prune` (dropping the cached data of titles no longer in use) runs only after a complete run: a cancelled
 * run has not seen every entry.
 */
export async function refreshAllTitles(
    ids: () => string[],
    refreshEntry: (id: string) => Promise<EntryRefreshOutcome>,
    prune: () => Promise<void>,
    onProgress: (done: number, total: number) => void,
    cancelled: () => boolean,
): Promise<RefreshAllResult> {
    const all = ids();
    const result: RefreshAllResult = { refreshed: 0, failures: [], skipped: 0, cancelled: false };
    onProgress(0, all.length);
    for (const [index, id] of all.entries()) {
        if (cancelled()) {
            result.cancelled = true;
            return result;
        }
        const outcome = await refreshOne(refreshEntry, id);
        if (outcome === "done") result.refreshed++;
        else if (outcome === "noid") result.skipped++;
        else result.failures.push({ id, reason: outcome });
        onProgress(index + 1, all.length);
    }
    try {
        await prune();
    } catch (error) {
        console.error("[Hoard] could not prune the source cache", error);
    }
    return result;
}
