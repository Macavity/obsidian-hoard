import {
    byName,
    byNumber,
    choiceComparator,
    type Compare,
    type MakeCompare,
    type SortChoice,
    type SortDir,
    statusRank,
    timeOf,
    unsetLast,
} from "../../../shared/listing/listOrder";
import { BOOK_STATUSES, type BookEntry } from "./model";
import { progressPercent } from "./progress";

export type BookSortKey = "dateAdded" | "title" | "author" | "rating" | "progress" | "status" | "started" | "finished";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const BOOK_SORT_KEYS: readonly { id: BookSortKey; defaultDir: SortDir }[] = [
    { id: "dateAdded", defaultDir: "desc" },
    { id: "title", defaultDir: "asc" },
    { id: "author", defaultDir: "asc" },
    { id: "rating", defaultDir: "desc" },
    { id: "progress", defaultDir: "desc" },
    { id: "status", defaultDir: "asc" },
    { id: "started", defaultDir: "asc" },
    { id: "finished", defaultDir: "desc" },
];

interface BookSortContext {
    today: string;
    authorOf: (e: BookEntry) => readonly string[];
}

/** Entries matching `unknown` after all others, whatever the direction. */
const unknownLast =
    (unknown: (e: BookEntry, ctx: BookSortContext) => boolean, then: MakeCompare<BookEntry, BookSortContext>): MakeCompare<BookEntry, BookSortContext> =>
    (dir, ctx) => {
        const rest = then(dir, ctx);
        return (a, b) => Number(unknown(a, ctx)) - Number(unknown(b, ctx)) || rest(a, b);
    };

const authorText = (e: BookEntry, ctx: BookSortContext): string => ctx.authorOf(e).join(", ");

const COMPARATORS: Record<BookSortKey, MakeCompare<BookEntry, BookSortContext>> = {
    dateAdded: byNumber((e) => timeOf(e.dateAdded)),
    title: byName(),
    author: unknownLast(
        (e, ctx) => authorText(e, ctx) === "",
        (dir, ctx) => (a, b) => (dir === "asc" ? 1 : -1) * authorText(a, ctx).localeCompare(authorText(b, ctx)),
    ),
    rating: unsetLast((e) => e.rating),
    // an unknown total has no share read, so it never mixes with a real 0 %
    progress: unknownLast((e) => e.totalPages <= 0, byNumber((e) => progressPercent(e))),
    status: unsetLast((e) => statusRank(BOOK_STATUSES, e.status)),
    started: unsetLast((e) => timeOf(e.dateStarted)),
    finished: unsetLast((e) => timeOf(e.dateFinished)),
};

/**
 * The order of a sort choice; the second criterion only breaks ties, an unknown key orders nothing. `authorOf` gives
 * the authors shown (the note's own, or the source's); by default the note's.
 */
export function bookComparator(choice: SortChoice, today: string, authorOf: (e: BookEntry) => readonly string[] = (e) => e.author): Compare<BookEntry> {
    return choiceComparator(COMPARATORS, choice, { today, authorOf });
}
