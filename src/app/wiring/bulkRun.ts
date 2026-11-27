/** A bulk action of the settings over every owner: "Refresh all titles", "Rewrite all note properties". */
export interface BulkAction {
    start(): void;
    /** The plugin unloads: a run stops after the entry in flight and closes its notice; no run starts any more. */
    stop(): void;
}

/**
 * Runs `run` on `start`, one run at a time: a click while a run is on (its question included) does nothing, so there
 * is never a second run. `run` is told whether the plugin has unloaded since.
 */
export function oneRunAtATime(run: (unloaded: () => boolean) => Promise<void>, failure: string): BulkAction {
    let active = false;
    let unloaded = false;
    return {
        start: () => {
            if (active || unloaded) return;
            active = true;
            run(() => unloaded)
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
