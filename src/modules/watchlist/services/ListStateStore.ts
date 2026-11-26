import { normalizeShelfLayout } from "../../../shared/listing/shelfLayout";
import type { LocalStore } from "../../../shared/storage/LocalStore";
import { isRecord } from "../../../shared/util/isRecord";
import { NO_FILTERS, type ListFilters } from "../domain/listFilter";
import { isSortKey, SORT_KEYS } from "../domain/listSort";
import { defaultStoredState, type StoredListState } from "../domain/listState";
import { SHELF_REGISTRY } from "../domain/shelves";

const STORE_KEY = "list";

// from the domain type: services do not import the design system
type SortChoice = StoredListState["sort"];
type SortDir = SortChoice["dir"];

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
    };
}

/** A stored sort: an unknown key falls back to the default, a broken direction to the key's own default. */
function readSort(v: unknown, fallback: SortChoice): SortChoice {
    if (!isRecord(v)) return fallback;
    const key = isSortKey(v.key) ? v.key : fallback.key;
    const keyDir = SORT_KEYS.find((k) => k.id === key)?.defaultDir ?? fallback.dir;
    return {
        key,
        dir: isDir(v.dir) ? v.dir : keyDir,
        secondKey: isSortKey(v.secondKey) ? v.secondKey : null,
        secondDir: isDir(v.secondDir) ? v.secondDir : fallback.secondDir,
    };
}

function readState(v: unknown): StoredListState {
    const defaults = defaultStoredState();
    if (!isRecord(v)) return defaults;
    return {
        view: v.view === "list" || v.view === "cards" ? v.view : defaults.view,
        filters: readFilters(v.filters),
        sort: readSort(v.sort, defaults.sort),
        layout: normalizeShelfLayout(v.layout, SHELF_REGISTRY),
        preset: isRecord(v.preset) ? readFilters(v.preset) : null,
    };
}

/** The list tab's view, filters, sort, rows and preset, kept device-local; read tolerantly, field by field. */
export class ListStateStore {
    constructor(private readonly store: Pick<LocalStore, "get" | "set">) {}

    load(): StoredListState {
        return this.store.get(STORE_KEY, readState) ?? defaultStoredState();
    }

    /** Merges `part` into what is stored and writes it. */
    async save(part: Partial<StoredListState>): Promise<void> {
        await this.store.set(STORE_KEY, { ...this.load(), ...part });
    }
}
