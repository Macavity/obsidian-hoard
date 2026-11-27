import type { SaveResult } from "../storage/EntryWriter";

export interface RewriteAllResult {
    /** Notes rewritten. */
    done: number;
    failed: number;
    /** The ids of the failed notes, in order. */
    failedIds: string[];
    cancelled: boolean;
}

/** Notes rewritten before the UI gets a turn again. */
const CHUNK_SIZE = 10;

const nextTurn = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, 0));

/** One note's rewrite; a rewrite that throws counts as failed, so one bad note never ends the run. */
async function rewriteOne(rewrite: (id: string) => Promise<SaveResult>, id: string): Promise<boolean> {
    try {
        return (await rewrite(id)).ok;
    } catch (error) {
        console.error("[Hoard] could not rewrite a note", error);
        return false;
    }
}

/**
 * Rewrites the notes one after the other, in chunks of ten with a pause for the UI between them. Progress is
 * reported at the start and after each chunk; cancelling is checked before each note, so the one in flight finishes.
 * A failed note is counted and its id kept, for the one notice at the end.
 */
export async function rewriteAllNotes(
    ids: () => readonly string[],
    rewrite: (id: string) => Promise<SaveResult>,
    onProgress: (done: number, total: number) => void,
    stopped: () => boolean,
): Promise<RewriteAllResult> {
    const all = ids();
    const result: RewriteAllResult = { done: 0, failed: 0, failedIds: [], cancelled: false };
    onProgress(0, all.length);
    for (const [index, id] of all.entries()) {
        if (stopped()) {
            result.cancelled = true;
            return result;
        }
        if (await rewriteOne(rewrite, id)) result.done++;
        else {
            result.failed++;
            result.failedIds.push(id);
        }
        const handled = index + 1;
        if (handled % CHUNK_SIZE === 0 || handled === all.length) {
            onProgress(handled, all.length);
            await nextTurn();
        }
    }
    return result;
}
