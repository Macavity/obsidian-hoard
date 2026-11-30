// The books' statuses as the UI offers them (tab, forms, detail view): picks, labels and the books' status rule.

import type { StatusVocabulary } from "../../../design-system/statusVocabulary";
import { labelFor } from "../../../shared/i18n/labels";
import { type BookEntry, isBookStatus, PICKABLE_BOOK_STATUSES } from "../domain/model";
import { stampLastRead } from "../../../shared/domain/progress";

export const bookStatuses: StatusVocabulary<BookEntry> = {
    picks: PICKABLE_BOOK_STATUSES,
    label: (status) => labelFor("comicStatus", status),
    knows: isBookStatus,
    change: (e, status, now) => (isBookStatus(status) ? stampLastRead(e, { ...e, status }, false, now) : e),
};
