// The watchlist's filter panel sections; the mapping to the stored filters is the list tab's.

import type { FilterSectionSpec } from "../../../design-system/FilterPanel";
import { categorySection, optionsOf, platformSection, ratingSection, statusSection } from "../../../design-system/ListPopovers";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import type { ReadonlySettings } from "../../settings/exports";
import { WATCH_STATUSES, WATCH_TYPES, type WatchEntry } from "../domain/model";

const NO_PRIORITY = "";

/** Type, Status, Rating, Priority, Category, Platform; the options come from the entries and the settings. */
export function filterSections(entries: readonly WatchEntry[], settings: Pick<ReadonlySettings, "priorities">): FilterSectionSpec[] {
    const priorities = settings.priorities.map((p) => p.name);
    return [
        { id: "type", label: t("list.filter.type"), options: optionsOf(WATCH_TYPES, (v) => labelFor("type", v)) },
        statusSection(WATCH_STATUSES, { title: t("list.filter.status"), recentlyArrived: t("list.filter.recentlyArrived"), label: (v) => labelFor("status", v) }),
        ratingSection(entries, { title: t("list.filter.rating"), empty: t("list.filter.empty") }),
        {
            id: "priority",
            label: t("list.filter.priority"),
            options: [...optionsOf(priorities, (v) => labelFor("priority", v)), { value: NO_PRIORITY, label: t("list.noPriority") }],
        },
        categorySection(entries, { title: t("list.filter.category"), none: t("list.noCategory") }),
        platformSection(entries, { title: t("list.filter.platform"), none: t("list.noPlatform"), label: (v) => labelFor("platform", v) }),
    ];
}
