import { isRecentlyReleased } from "./listOrder";

/** Category value of an entry without any category, so "none" is excludable like a real one. */
export const NO_CATEGORY = "";

/** Platform value of an entry without any platform, so "none" is excludable like a real one. */
export const NO_PLATFORM = "";

export interface CommonFilterCriteria {
    favoritesOnly: boolean;
    recentlyArrivedOnly: boolean;
    ratingEmptyOnly: boolean;
    typeExclude: ReadonlySet<string>;
    statusExclude: ReadonlySet<string>;
    ratingExclude: ReadonlySet<string>;
    priorityExclude: ReadonlySet<string>;
    categoryExclude: ReadonlySet<string>;
    platformExclude: ReadonlySet<string>;
}

export interface CommonFilterable {
    favorite: boolean;
    type: string;
    status: string;
    rating: number;
    priority: string;
    /** YYYY-MM-DD, "" = none. */
    releaseDate: string;
    category: readonly string[];
    platform: readonly string[];
}

function passesStatus(item: CommonFilterable, c: CommonFilterCriteria, today: string): boolean {
    // Recently arrived replaces the status filter
    if (c.recentlyArrivedOnly) return isRecentlyReleased(item.releaseDate, today);
    return !c.statusExclude.has(item.status);
}

function passesRating(item: CommonFilterable, c: CommonFilterCriteria): boolean {
    // rating 0 = un-rated, not a real value; only the Empty toggle shows those
    if (c.ratingEmptyOnly) return item.rating === 0;
    if (c.ratingExclude.size === 0) return true;
    return item.rating !== 0 && !c.ratingExclude.has(`${item.rating}★`);
}

function passesCategory(item: CommonFilterable, c: CommonFilterCriteria): boolean {
    if (c.categoryExclude.size === 0) return true;
    const values = item.category.length > 0 ? item.category : [NO_CATEGORY];
    return values.some((v) => !c.categoryExclude.has(v));
}

function passesPlatform(item: CommonFilterable, c: CommonFilterCriteria): boolean {
    if (c.platformExclude.size === 0) return true;
    const values = item.platform.length > 0 ? item.platform : [NO_PLATFORM];
    return values.some((v) => !c.platformExclude.has(v));
}

export function passesCommonFilters(item: CommonFilterable, c: CommonFilterCriteria, today: string): boolean {
    if (c.favoritesOnly && !item.favorite) return false;
    if (c.typeExclude.has(item.type)) return false;
    if (!passesStatus(item, c, today)) return false;
    if (!passesRating(item, c)) return false;
    // "" is a real option — no-priority items are excludable like any other
    if (c.priorityExclude.has(item.priority)) return false;
    return passesCategory(item, c) && passesPlatform(item, c);
}
