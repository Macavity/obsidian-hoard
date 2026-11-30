// The books' filter panel sections: Status (every status the books know), Rating, Category, Platform.

import { readingFilterSections } from "../../../design-system/ReadingTab";
import { labelFor } from "../../../shared/i18n/labels";
import { BOOK_STATUSES } from "../domain/model";

export const bookFilterSections = readingFilterSections(BOOK_STATUSES, (v) => labelFor("comicStatus", v), (v) => labelFor("platform", v));
