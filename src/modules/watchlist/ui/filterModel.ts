// The watchlist's filter panel: its sections, and the mapping between the panel's draft and the stored filters.

import type { FilterDraft, FilterOption, FilterPanelTexts, FilterSectionSpec } from "../../../design-system/FilterPanel";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { NO_CATEGORY } from "../../../shared/listing/filterCriteria";
import type { ReadonlySettings } from "../../settings/exports";
import { usedCategories } from "../../../shared/listing/category";
import type { ListFilters } from "../../../shared/listing/listFilter";
import { ratingOptions } from "../../../shared/listing/ratingOptions";
import { WATCH_STATUSES, WATCH_TYPES, type WatchEntry } from "../domain/model";

type Exclusion = "typeExclude" | "statusExclude" | "ratingExclude" | "priorityExclude" | "categoryExclude";

/** Section id → the stored list of names it leaves out. */
const EXCLUDES: Record<string, Exclusion> = {
    type: "typeExclude",
    status: "statusExclude",
    rating: "ratingExclude",
    priority: "priorityExclude",
    category: "categoryExclude",
};

const RECENTLY_ARRIVED = "recentlyArrived";
const RATING_EMPTY = "ratingEmpty";

const NO_PRIORITY = "";

const optionsOf = (values: readonly string[], label: (v: string) => string): FilterOption[] => values.map((value) => ({ value, label: label(value) }));

/** Type, Status, Rating, Priority, Category; the options come from the entries and the settings. */
export function filterSections(entries: readonly WatchEntry[], settings: Pick<ReadonlySettings, "priorities">): FilterSectionSpec[] {
    const priorities = settings.priorities.map((p) => p.name);
    return [
        { id: "type", label: t("list.filter.type"), options: optionsOf(WATCH_TYPES, (v) => labelFor("type", v)) },
        {
            id: "status",
            label: t("list.filter.status"),
            options: optionsOf(WATCH_STATUSES, (v) => labelFor("status", v)),
            exclusive: { id: RECENTLY_ARRIVED, label: `✦ ${t("list.filter.recentlyArrived")}` },
        },
        {
            id: "rating",
            label: t("list.filter.rating"),
            options: optionsOf(ratingOptions(entries), (v) => v),
            exclusive: { id: RATING_EMPTY, label: t("list.filter.empty") },
        },
        {
            id: "priority",
            label: t("list.filter.priority"),
            options: [...optionsOf(priorities, (v) => labelFor("priority", v)), { value: NO_PRIORITY, label: t("list.noPriority") }],
        },
        {
            id: "category",
            label: t("list.filter.category"),
            options: [...optionsOf(usedCategories(entries), (v) => v), { value: NO_CATEGORY, label: t("list.noCategory") }],
        },
    ];
}

export function toDraft(f: ListFilters): FilterDraft {
    const excludes: Record<string, Set<string>> = {};
    for (const [section, list] of Object.entries(EXCLUDES)) excludes[section] = new Set(f[list]);
    const exclusives = new Set<string>();
    if (f.recentlyArrivedOnly) exclusives.add(RECENTLY_ARRIVED);
    if (f.ratingEmptyOnly) exclusives.add(RATING_EMPTY);
    return { excludes, exclusives, favoritesOnly: f.favoritesOnly };
}

export function fromDraft(d: FilterDraft): ListFilters {
    const list = (section: string): string[] => [...(d.excludes[section] ?? [])];
    return {
        favoritesOnly: d.favoritesOnly,
        recentlyArrivedOnly: d.exclusives.has(RECENTLY_ARRIVED),
        ratingEmptyOnly: d.exclusives.has(RATING_EMPTY),
        typeExclude: list("type"),
        statusExclude: list("status"),
        ratingExclude: list("rating"),
        priorityExclude: list("priority"),
        categoryExclude: list("category"),
    };
}

export function filterPanelTexts(): FilterPanelTexts {
    return {
        selectAll: t("list.filter.selectAll"),
        deselectAll: t("list.filter.deselectAll"),
        save: t("list.filter.save"),
        delete: t("list.filter.delete"),
        favorites: t("list.filter.favorites"),
        all: t("list.filter.all"),
        apply: t("list.filter.apply"),
    };
}
