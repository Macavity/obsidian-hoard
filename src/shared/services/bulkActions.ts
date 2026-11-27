// The actions on a multi-select of any owner: every entry on its own, a failure counted and the rest carried on.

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
export async function removeMany(ids: readonly string[], writer: { remove(id: string): Promise<void> }): Promise<BulkResult> {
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

/** The reader and writer a bulk change needs. */
export interface BulkEntries<E> {
    read: { get(id: string): E | undefined };
    writer: { save(before: E, after: E, opts: { bulk: boolean }): Promise<{ ok: boolean }> };
}

/** Writes one change as part of a bulk run (no notice of its own); false when the entry is gone or the save wrote nothing. */
async function changeOne<E>(id: string, change: (e: E, now: Date) => E, entries: BulkEntries<E>, now: Date): Promise<boolean> {
    const before = entries.read.get(id);
    if (!before) return false;
    try {
        return (await entries.writer.save(before, change(before, now), { bulk: true })).ok;
    } catch (e) {
        console.error("[Hoard] could not change a selected title", e);
        return false;
    }
}

/** Applies `change` to every entry of `ids`, one after the other, as bulk writes; an entry that is gone counts as failed. */
export async function changeMany<E>(ids: readonly string[], change: (e: E, now: Date) => E, entries: BulkEntries<E>, now: () => Date): Promise<BulkResult> {
    const result: BulkResult = { done: 0, failed: 0, failedIds: [] };
    for (const id of ids) tally(result, id, await changeOne(id, change, entries, now()));
    return result;
}
