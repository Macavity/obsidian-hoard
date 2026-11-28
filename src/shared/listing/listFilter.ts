import { passesCommonFilters, type CommonFilterable, type CommonFilterCriteria } from "./filterCriteria";

/** The filters of the list as stored: flags, and per section the names left out. */
export interface ListFilters {
    favoritesOnly: boolean;
    recentlyArrivedOnly: boolean;
    ratingEmptyOnly: boolean;
    typeExclude: string[];
    statusExclude: string[];
    /** Option labels as `ratingOptions` gives them, e.g. "4★", "4½★". */
    ratingExclude: string[];
    priorityExclude: string[];
    categoryExclude: string[];
    platformExclude: string[];
}

/** Shared: callers copy before they change it. */
export const NO_FILTERS: ListFilters = {
    favoritesOnly: false,
    recentlyArrivedOnly: false,
    ratingEmptyOnly: false,
    typeExclude: [],
    statusExclude: [],
    ratingExclude: [],
    priorityExclude: [],
    categoryExclude: [],
    platformExclude: [],
};

const FLAGS = ["favoritesOnly", "recentlyArrivedOnly", "ratingEmptyOnly"] as const;
const EXCLUSIONS = ["typeExclude", "statusExclude", "ratingExclude", "priorityExclude", "categoryExclude", "platformExclude"] as const;

export function hasActiveFilter(f: ListFilters): boolean {
    return FLAGS.some((flag) => f[flag]) || EXCLUSIONS.some((list) => f[list].length > 0);
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
    const left = new Set(a);
    const right = new Set(b);
    return left.size === right.size && [...left].every((v) => right.has(v));
};

/** Same flags and the same names left out, whatever their order. */
export function sameFilters(a: ListFilters, b: ListFilters): boolean {
    return FLAGS.every((flag) => a[flag] === b[flag]) && EXCLUSIONS.every((list) => sameSet(a[list], b[list]));
}

/** The key the common filter checks for a rating label: "4½★" → "4.5★", "½★" → "0.5★". */
const ratingKey = (label: string): string => label.replace(/^(\d*)½/, (_m, whole: string) => `${whole || "0"}.5`);

/** Categories and platforms compare without case and outer spaces, as the By category shelf and the filter options group them. */
const nameKey = (name: string): string => name.trim().toLowerCase();

function criteriaOf(f: ListFilters): CommonFilterCriteria {
    return {
        favoritesOnly: f.favoritesOnly,
        recentlyArrivedOnly: f.recentlyArrivedOnly,
        ratingEmptyOnly: f.ratingEmptyOnly,
        typeExclude: new Set(f.typeExclude),
        statusExclude: new Set(f.statusExclude),
        ratingExclude: new Set(f.ratingExclude.map(ratingKey)),
        priorityExclude: new Set(f.priorityExclude),
        categoryExclude: new Set(f.categoryExclude.map(nameKey)),
        platformExclude: new Set(f.platformExclude.map(nameKey)),
    };
}

/**
 * The entries passing the filters and, when a search is active (`matched` not null), matching it; order kept. An owner
 * without types or priorities leaves them out of its entries, which then read as "".
 */
export function visibleEntries<E extends Omit<CommonFilterable, "type" | "priority"> & Partial<Pick<CommonFilterable, "type" | "priority">> & { id: string }>(entries: readonly E[], f: ListFilters, matched: ReadonlySet<string> | null, today: string): E[] {
    const criteria = criteriaOf(f);
    const filterable = (e: E): CommonFilterable => ({
        ...e,
        type: e.type ?? "",
        priority: e.priority ?? "",
        category: criteria.categoryExclude.size > 0 ? e.category.map(nameKey) : e.category,
        platform: criteria.platformExclude.size > 0 ? e.platform.map(nameKey) : e.platform,
    });
    return entries.filter((e) => (matched === null || matched.has(e.id)) && passesCommonFilters(filterable(e), criteria, today));
}
