import type { LocalStore } from "../../shared/storage/LocalStore";

/** Collapsed seasons per entry in the device-local store; they follow a rename and go with a removal. */
export interface StoredSeasonFolds {
    get(id: string): readonly number[];
    set(id: string, collapsed: readonly number[]): void;
    renamed(from: string, to: string): void;
    removed(id: string): void;
}

const keyOf = (id: string): string => `collapsedSeasons:${id}`;

/** Season indices from the store; anything else reads as none. */
const readIndices = (v: unknown): number[] | undefined =>
    Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && Number(n) >= 0) : undefined;

const logged = (p: Promise<void>): void => {
    p.catch((e: unknown) => console.error("[Hoard] could not save the collapsed seasons", e));
};

export function storedSeasonFolds(local: Pick<LocalStore, "get" | "set" | "delete" | "renameKey">): StoredSeasonFolds {
    return {
        get: (id) => local.get(keyOf(id), readIndices) ?? [],
        set: (id, collapsed) => logged(collapsed.length > 0 ? local.set(keyOf(id), collapsed) : local.delete(keyOf(id))),
        renamed: (from, to) => logged(local.renameKey(keyOf(from), keyOf(to))),
        removed: (id) => logged(local.delete(keyOf(id))),
    };
}
