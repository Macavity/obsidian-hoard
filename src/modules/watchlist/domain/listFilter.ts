import { passesCommonFilters, type CommonFilterCriteria } from "../../../shared/listing/filterCriteria";
import type { WatchEntry } from "./model";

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
};

const FLAGS = ["favoritesOnly", "recentlyArrivedOnly", "ratingEmptyOnly"] as const;
const EXCLUSIONS = ["typeExclude", "statusExclude", "ratingExclude", "priorityExclude", "categoryExclude"] as const;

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

/** The label of a rating: whole stars "4★", half steps "4½★" (and "½★"). */
function ratingLabel(rating: number): string {
    const whole = Math.floor(rating);
    if (rating === whole) return `${whole}★`;
    return `${whole > 0 ? whole : ""}½★`;
}

/** The key the common filter checks for a rating label: "4½★" → "4.5★", "½★" → "0.5★". */
const ratingKey = (label: string): string => label.replace(/^(\d*)½/, (_m, whole: string) => `${whole || "0"}.5`);

/** Categories compare without case and outer spaces, as the By category shelf and the filter options group them. */
const categoryKey = (name: string): string => name.trim().toLowerCase();

function criteriaOf(f: ListFilters): CommonFilterCriteria {
    return {
        favoritesOnly: f.favoritesOnly,
        recentlyArrivedOnly: f.recentlyArrivedOnly,
        ratingEmptyOnly: f.ratingEmptyOnly,
        typeExclude: new Set(f.typeExclude),
        statusExclude: new Set(f.statusExclude),
        ratingExclude: new Set(f.ratingExclude.map(ratingKey)),
        priorityExclude: new Set(f.priorityExclude),
        categoryExclude: new Set(f.categoryExclude.map(categoryKey)),
    };
}


/** The entries passing the filters and, when a search is active (`matched` not null), matching it; order kept. */
export function visibleEntries(
    entries: readonly WatchEntry[],
    f: ListFilters,
    matched: ReadonlySet<string> | null,
    today: string,
): WatchEntry[] {
    const criteria = criteriaOf(f);
    const filterable = (e: WatchEntry): WatchEntry => (criteria.categoryExclude.size > 0 ? { ...e, category: e.category.map(categoryKey) } : e);
    return entries.filter((e) => (matched === null || matched.has(e.id)) && passesCommonFilters(filterable(e), criteria, today));
}

const WHOLE_STARS = [1, 2, 3, 4, 5];

/** The rating options of the filter: 1★ to 5★, plus each half step that an entry has. */
export function ratingOptions(entries: readonly WatchEntry[]): string[] {
    const halves = entries.map((e) => e.rating).filter((r) => r > 0 && r < 5 && Number.isInteger(r * 2) && !Number.isInteger(r));
    const ratings = [...new Set([...WHOLE_STARS, ...halves])].sort((a, b) => a - b);
    return ratings.map(ratingLabel);
}
