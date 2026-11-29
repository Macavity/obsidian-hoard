/** A bulk action over owners: "Refresh all titles", "Fetch missing source data", one owner's "fill gaps". `A`: what a start hands the run. */
export interface BulkAction<A extends unknown[] = []> {
    start(...args: A): void;
    /** The plugin unloads: a run stops after the entry in flight and closes its notice; no run starts any more. */
    stop(): void;
}

/**
 * Runs `run` on `start`, one run at a time: a click while a run is on (its question included) does nothing, so there
 * is never a second run. `run` is told whether the plugin has unloaded since.
 */
export function oneRunAtATime<A extends unknown[] = []>(run: (unloaded: () => boolean, ...args: A) => Promise<void>, failure: string): BulkAction<A> {
    let active = false;
    let unloaded = false;
    return {
        start: (...args) => {
            if (active || unloaded) return;
            active = true;
            run(() => unloaded, ...args)
                .catch((error: unknown) => console.error(failure, error))
                .finally(() => {
                    active = false;
                });
        },
        stop: () => {
            unloaded = true;
        },
    };
}

/** Each id of every owner with the owner it belongs to, in order; ids are note paths, so no two owners share one. */
export function byId<O extends { ids(): string[] }>(owners: readonly O[]): Map<string, O> {
    const ownerOf = new Map<string, O>();
    for (const owner of owners) for (const id of owner.ids()) ownerOf.set(id, owner);
    return ownerOf;
}
