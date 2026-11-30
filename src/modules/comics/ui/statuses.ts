// The comics' statuses as the UI offers them (tab, forms, detail view): picks, labels and the comics' status rule.

import type { StatusVocabulary } from "../../../design-system/statusVocabulary";
import { labelFor } from "../../../shared/i18n/labels";
import { type ComicEntry, isComicStatus, PICKABLE_COMIC_STATUSES } from "../domain/model";
import { stampProgress } from "../../../shared/domain/progress";

export const comicStatuses: StatusVocabulary<ComicEntry> = {
    picks: PICKABLE_COMIC_STATUSES,
    label: (status) => labelFor("comicStatus", status),
    knows: isComicStatus,
    change: (e, status, now) => (isComicStatus(status) ? stampProgress("lastRead", e, { ...e, status }, false, now) : e),
};
