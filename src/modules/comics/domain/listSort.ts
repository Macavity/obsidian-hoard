import type { Compare, SortChoice } from "../../../shared/listing/listOrder";
import { READING_SORT_KEYS, readingComparator, type ReadingProgress } from "../../../shared/listing/readingOrder";
import { COMIC_STATUSES, type ComicEntry } from "./model";
import { percentOf } from "../../../shared/domain/progress";
import { comicProgress, totalCount } from "./progress";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const COMIC_SORT_KEYS = READING_SORT_KEYS;

const PROGRESS: ReadingProgress<ComicEntry> = {
    unknown: (e, today) => totalCount(e, today) === 0,
    percent: (e, today) => percentOf(comicProgress(e, today)),
};

/**
 * The order of a sort choice; the second criterion only breaks ties, an unknown key orders nothing. `authorOf` gives
 * the authors shown (the note's own, or the source's); by default the note's.
 */
export function comicComparator(choice: SortChoice, today: string, authorOf: (e: ComicEntry) => readonly string[] = (e) => e.author): Compare<ComicEntry> {
    return readingComparator(COMIC_STATUSES, PROGRESS, choice, today, authorOf);
}
