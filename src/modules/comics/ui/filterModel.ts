// The comics' filter panel sections: Status (every status the comics know), Rating, Category, Platform.

import { readingFilterSections } from "../../../design-system/ReadingTab";
import { labelFor } from "../../../shared/i18n/labels";
import { COMIC_STATUSES } from "../domain/model";

export const comicFilterSections = readingFilterSections(COMIC_STATUSES, (v) => labelFor("comicStatus", v), (v) => labelFor("platform", v));
