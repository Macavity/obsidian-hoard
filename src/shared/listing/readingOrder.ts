import type { EntryBase } from "../domain/entry";
import { byName, byNumber, choiceComparator, type Compare, type MakeCompare, type SortChoice, type SortDir, statusRank, timeOf, unsetLast } from "./listOrder";

/** The sort keys of an owner whose entries have authors and a read-over-total progress. */
export type ReadingSortKey = "dateAdded" | "title" | "author" | "rating" | "progress" | "status" | "started" | "finished";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const READING_SORT_KEYS: readonly { id: ReadingSortKey; defaultDir: SortDir }[] = [
    { id: "dateAdded", defaultDir: "desc" },
    { id: "title", defaultDir: "asc" },
    { id: "author", defaultDir: "asc" },
    { id: "rating", defaultDir: "desc" },
    { id: "progress", defaultDir: "desc" },
    { id: "status", defaultDir: "asc" },
    { id: "started", defaultDir: "asc" },
    { id: "finished", defaultDir: "desc" },
];

/** What the progress key reads of an entry: whether its total is unknown, else its share read (0–100). */
export interface ReadingProgress<E> {
    unknown(e: E, today: string): boolean;
    percent(e: E, today: string): number;
}

interface ReadingSortContext<E> {
    today: string;
    authorOf: (e: E) => readonly string[];
}

/** Entries matching `unknown` after all others, whatever the direction. */
const unknownLast =
    <T, C>(unknown: (e: T, ctx: C) => boolean, then: MakeCompare<T, C>): MakeCompare<T, C> =>
    (dir, ctx) => {
        const rest = then(dir, ctx);
        return (a, b) => Number(unknown(a, ctx)) - Number(unknown(b, ctx)) || rest(a, b);
    };

function comparators<E extends EntryBase>(statuses: readonly string[], progress: ReadingProgress<E>): Record<ReadingSortKey, MakeCompare<E, ReadingSortContext<E>>> {
    const authorText = (e: E, ctx: ReadingSortContext<E>): string => ctx.authorOf(e).join(", ");
    return {
        dateAdded: byNumber((e) => timeOf(e.dateAdded)),
        title: byName(),
        author: unknownLast(
            (e, ctx) => authorText(e, ctx) === "",
            (dir, ctx) => (a, b) => (dir === "asc" ? 1 : -1) * authorText(a, ctx).localeCompare(authorText(b, ctx)),
        ),
        rating: unsetLast((e) => e.rating),
        // an unknown total has no share read, so it never mixes with a real 0 %
        progress: unknownLast((e, ctx) => progress.unknown(e, ctx.today), byNumber((e, ctx) => progress.percent(e, ctx.today))),
        status: unsetLast((e) => statusRank(statuses, e.status)),
        started: unsetLast((e) => timeOf(e.dateStarted)),
        finished: unsetLast((e) => timeOf(e.dateFinished)),
    };
}

/**
 * The order of a sort choice over entries with authors and progress; the second criterion only breaks ties, an
 * unknown key orders nothing. `statuses` is the owner's status order, `authorOf` gives the authors shown.
 */
export function readingComparator<E extends EntryBase>(
    statuses: readonly string[],
    progress: ReadingProgress<E>,
    choice: SortChoice,
    today: string,
    authorOf: (e: E) => readonly string[],
): Compare<E> {
    return choiceComparator(comparators(statuses, progress), choice, { today, authorOf });
}
