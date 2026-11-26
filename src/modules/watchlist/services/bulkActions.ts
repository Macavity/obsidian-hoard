// The actions on a multi-select: every entry on its own, a failure counted and the rest carried on.

import type { WatchStatus } from "../domain/model";
import { changeStatus } from "../domain/progress";
import type { WatchlistRead } from "./WatchlistReader";
import type { WatchlistWrite } from "./WatchlistWriter";

/** How many entries the action changed, how many it could not, and which (ids, in order). */
export interface BulkResult {
    done: number;
    failed: number;
    failedIds: string[];
}

/** Counts one entry's outcome. */
function tally(result: BulkResult, id: string, ok: boolean): void {
    if (ok) result.done++;
    else {
        result.failed++;
        result.failedIds.push(id);
    }
}

/** Removals running at once. */
const BLOCK = 10;

/** Moves the notes of `ids` to the trash, ten at a time; a failed one is counted and the rest go on. */
export async function removeMany(ids: readonly string[], writer: Pick<WatchlistWrite, "remove">): Promise<BulkResult> {
    const result: BulkResult = { done: 0, failed: 0, failedIds: [] };
    for (let start = 0; start < ids.length; start += BLOCK) {
        const block = ids.slice(start, start + BLOCK);
        const settled = await Promise.allSettled(block.map((id) => writer.remove(id)));
        for (const [i, outcome] of settled.entries()) {
            if (outcome.status === "rejected") console.error("[Hoard] could not remove a selected title", outcome.reason);
            tally(result, block[i] ?? "", outcome.status === "fulfilled");
        }
    }
    return result;
}

/** Writes one status change as part of a bulk run (no notice of its own); false when the entry is gone or the save wrote nothing. */
async function setStatus(id: string, status: WatchStatus, read: Pick<WatchlistRead, "get">, writer: Pick<WatchlistWrite, "save">, now: Date): Promise<boolean> {
    const before = read.get(id);
    if (!before) return false;
    try {
        return (await writer.save(before, changeStatus(before, status, now), { bulk: true })).ok;
    } catch (e) {
        console.error("[Hoard] could not set the status of a selected title", e);
        return false;
    }
}

/** Sets `status` on every entry of `ids` the way a single status change does; an entry that is gone counts as failed. */
export async function setStatusMany(
    ids: readonly string[],
    status: WatchStatus,
    read: Pick<WatchlistRead, "get">,
    writer: Pick<WatchlistWrite, "save">,
    now: () => Date,
): Promise<BulkResult> {
    const result: BulkResult = { done: 0, failed: 0, failedIds: [] };
    for (const id of ids) tally(result, id, await setStatus(id, status, read, writer, now()));
    return result;
}
