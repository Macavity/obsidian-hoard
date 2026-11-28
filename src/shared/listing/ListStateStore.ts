import type { LocalStore } from "../storage/LocalStore";
import { isRecord } from "../util/isRecord";
import { NO_FILTERS, type ListFilters } from "./listFilter";
import type { SortChoice, SortDir } from "./listOrder";
import { defaultStoredState, type StoredListState } from "./listState";
import { normalizeShelfLayout, type ShelfRegistry } from "./shelfLayout";

/** What one list keeps on the device, and under which key: its shelves, its sort keys and its default sort. */
export interface ListStateSpec {
    storeKey: string;
    registry: ShelfRegistry;
    sortKeys: readonly { id: string; defaultDir: SortDir }[];
    defaultSort: SortChoice;
}

const isDir = (v: unknown): v is SortDir => v === "asc" || v === "desc";

function flag(r: Record<string, unknown>, key: keyof ListFilters, fallback: boolean): boolean {
    const v = r[key];
    return typeof v === "boolean" ? v : fallback;
}

/** The strings of a stored list; unknown names are harmless, so they are kept. */
function names(r: Record<string, unknown>, key: keyof ListFilters): string[] {
    const v = r[key];
    return Array.isArray(v) ? v.filter((n): n is string => typeof n === "string") : [];
}

/** Filters from whatever was stored, each field on its own falling back to "no filter". */
function readFilters(v: unknown): ListFilters {
    const r = isRecord(v) ? v : {};
    return {
        favoritesOnly: flag(r, "favoritesOnly", NO_FILTERS.favoritesOnly),
        recentlyArrivedOnly: flag(r, "recentlyArrivedOnly", NO_FILTERS.recentlyArrivedOnly),
        ratingEmptyOnly: flag(r, "ratingEmptyOnly", NO_FILTERS.ratingEmptyOnly),
        typeExclude: names(r, "typeExclude"),
        statusExclude: names(r, "statusExclude"),
        ratingExclude: names(r, "ratingExclude"),
        priorityExclude: names(r, "priorityExclude"),
        categoryExclude: names(r, "categoryExclude"),
        platformExclude: names(r, "platformExclude"),
    };
}

/** A stored sort: an unknown key falls back to the default, a broken direction to the key's own default. */
function readSort(v: unknown, spec: ListStateSpec): SortChoice {
    const fallback = spec.defaultSort;
    if (!isRecord(v)) return { ...fallback };
    const known = (key: unknown): key is string => spec.sortKeys.some((k) => k.id === key);
    const key = known(v.key) ? v.key : fallback.key;
    const keyDir = spec.sortKeys.find((k) => k.id === key)?.defaultDir ?? fallback.dir;
    return {
        key,
        dir: isDir(v.dir) ? v.dir : keyDir,
        secondKey: known(v.secondKey) ? v.secondKey : null,
        secondDir: isDir(v.secondDir) ? v.secondDir : fallback.secondDir,
    };
}

function readState(v: unknown, spec: ListStateSpec): StoredListState {
    const defaults = defaultStoredState(spec);
    if (!isRecord(v)) return defaults;
    return {
        view: v.view === "list" || v.view === "cards" ? v.view : defaults.view,
        filters: readFilters(v.filters),
        sort: readSort(v.sort, spec),
        layout: normalizeShelfLayout(v.layout, spec.registry),
        preset: isRecord(v.preset) ? readFilters(v.preset) : null,
    };
}

/** A list tab's view, filters, sort, rows and preset, kept device-local under the list's key; read tolerantly, field by field. */
export class ListStateStore {
    constructor(
        private readonly store: Pick<LocalStore, "get" | "set">,
        private readonly spec: ListStateSpec,
    ) {}

    load(): StoredListState {
        return this.store.get(this.spec.storeKey, (v) => readState(v, this.spec)) ?? defaultStoredState(this.spec);
    }

    /** Merges `part` into what is stored and writes it. */
    async save(part: Partial<StoredListState>): Promise<void> {
        await this.store.set(this.spec.storeKey, { ...this.load(), ...part });
    }
}
