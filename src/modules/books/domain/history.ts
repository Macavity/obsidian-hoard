import { counterChange, entryChanges, type HistoryChange } from "../../../shared/domain/history";
import type { BookEntry } from "./model";

const PAGES = "p";

/** What an edit changed that the history records: read pages, status, rating. */
export function bookHistoryOf(before: BookEntry, after: BookEntry): HistoryChange[] {
    return entryChanges(before, after, counterChange(PAGES, before.pagesRead, after.pagesRead));
}
