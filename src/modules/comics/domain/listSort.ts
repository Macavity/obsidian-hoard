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
import { COMIC_STATUSES, type ComicEntry } from "./model";
import { progressPercent, totalCount } from "./progress";

export type ComicSortKey = "dateAdded" | "title" | "author" | "rating" | "progress" | "status" | "started" | "finished";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const COMIC_SORT_KEYS: readonly { id: ComicSortKey; defaultDir: SortDir }[] = [
    { id: "dateAdded", defaultDir: "desc" },
    { id: "title", defaultDir: "asc" },
    { id: "author", defaultDir: "asc" },
    { id: "rating", defaultDir: "desc" },
    { id: "progress", defaultDir: "desc" },
    { id: "status", defaultDir: "asc" },
    { id: "started", defaultDir: "asc" },
    { id: "finished", defaultDir: "desc" },
];

interface ComicSortContext {
    today: string;
    authorOf: (e: ComicEntry) => readonly string[];
}

/** Entries matching `unknown` after all others, whatever the direction. */
const unknownLast =
    (unknown: (e: ComicEntry, ctx: ComicSortContext) => boolean, then: MakeCompare<ComicEntry, ComicSortContext>): MakeCompare<ComicEntry, ComicSortContext> =>
    (dir, ctx) => {
        const rest = then(dir, ctx);
        return (a, b) => Number(unknown(a, ctx)) - Number(unknown(b, ctx)) || rest(a, b);
    };

const authorText = (e: ComicEntry, ctx: ComicSortContext): string => ctx.authorOf(e).join(", ");

const COMPARATORS: Record<ComicSortKey, MakeCompare<ComicEntry, ComicSortContext>> = {
    dateAdded: byNumber((e) => timeOf(e.dateAdded)),
    title: byName(),
    author: unknownLast(
        (e, ctx) => authorText(e, ctx) === "",
        (dir, ctx) => (a, b) => (dir === "asc" ? 1 : -1) * authorText(a, ctx).localeCompare(authorText(b, ctx)),
    ),
    rating: unsetLast((e) => e.rating),
    // an unknown total has no share read, so it never mixes with a real 0 %
    progress: unknownLast((e, ctx) => totalCount(e, ctx.today) === 0, byNumber((e, ctx) => progressPercent(e, ctx.today))),
    status: unsetLast((e) => statusRank(COMIC_STATUSES, e.status)),
    started: unsetLast((e) => timeOf(e.dateStarted)),
    finished: unsetLast((e) => timeOf(e.dateFinished)),
};

/**
 * The order of a sort choice; the second criterion only breaks ties, an unknown key orders nothing. `authorOf` gives
 * the authors shown (the note's own, or the source's); by default the note's.
 */
export function comicComparator(choice: SortChoice, today: string, authorOf: (e: ComicEntry) => readonly string[] = (e) => e.author): Compare<ComicEntry> {
    return choiceComparator(COMPARATORS, choice, { today, authorOf });
}
