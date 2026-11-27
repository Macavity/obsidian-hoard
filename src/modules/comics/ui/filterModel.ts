// The comics' filter panel sections: Status, Rating, Category; favourites are the panel's own toggle.

import type { FilterSectionSpec } from "../../../design-system/FilterPanel";
import { categorySection, ratingSection, statusSection } from "../../../design-system/ListPopovers";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { COMIC_STATUSES, type ComicEntry } from "../domain/model";

export function comicFilterSections(entries: readonly ComicEntry[]): FilterSectionSpec[] {
    return [
        statusSection(COMIC_STATUSES, { title: t("list.filter.status"), recentlyArrived: t("list.filter.recentlyArrived"), label: (v) => labelFor("comicStatus", v) }),
        ratingSection(entries, { title: t("list.filter.rating"), empty: t("list.filter.empty") }),
        categorySection(entries, { title: t("list.filter.category"), none: t("list.noCategory") }),
    ];
}
