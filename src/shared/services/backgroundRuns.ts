import type { ApiCheckQueue } from "../api/apiCheckQueue";
import { checkResultOf, type LookupResult } from "../api/lookup";
import type { DeviceSourceCache } from "./SourceCache";

/**
 * Background source fetches on the shared queue, once per tag: a card scrolled past twice asks once. A task that fails
 * is logged; the queue drops tasks that have not started when it stops.
 */
export class BackgroundRuns {
    /** Tags queued or running. */
    private readonly running = new Set<string>();

    constructor(private readonly queue: Pick<ApiCheckQueue, "enqueue">) {}

    run(tag: string, task: () => Promise<unknown>): void {
        if (this.running.has(tag)) return;
        this.running.add(tag);
        void this.queue
            .enqueue(task)
            .catch((error: unknown) => console.error("[Hoard] could not refresh source data", error))
            .finally(() => this.running.delete(tag));
    }
}

/** Records a lookup that found nothing as the check of every field, in one save; a found result records nothing. */
export async function recordLookupFailure<F extends string>(
    cache: Pick<DeviceSourceCache<unknown, F>, "batch" | "recordCheck">,
    key: string,
    fields: readonly F[],
    result: LookupResult<unknown>,
): Promise<void> {
    const check = checkResultOf(result);
    if (!check) return;
    await cache.batch(async () => {
        for (const field of fields) await cache.recordCheck(key, field, check);
    });
}
