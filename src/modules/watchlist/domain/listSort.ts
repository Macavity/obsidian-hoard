import {
    byName,
    byNumber,
    choiceComparator,
    compareByOrder,
    type MakeCompare,
    type SortChoice,
    type SortDir,
    statusRank,
    timeOf,
    unsetLast,
} from "../../../shared/listing/listOrder";
import { WATCH_STATUSES, type WatchEntry } from "./model";
import { percentOf } from "../../../shared/domain/progress";
import { remainingMinutes, watchedMinutes, watchProgress } from "./progress";

export type SortKey =
    | "title"
    | "dateAdded"
    | "progress"
    | "rating"
    | "priority"
    | "started"
    | "status"
    | "dateWatched"
    | "timeLeft"
    | "timeWatched";

/** Every sort key in the order the popover offers them, with the direction a newly chosen key starts in. */
export const SORT_KEYS: readonly { id: SortKey; defaultDir: SortDir }[] = [
    { id: "title", defaultDir: "asc" },
    { id: "dateAdded", defaultDir: "desc" },
    { id: "progress", defaultDir: "desc" },
    { id: "rating", defaultDir: "desc" },
    { id: "priority", defaultDir: "asc" },
    { id: "started", defaultDir: "asc" },
    { id: "status", defaultDir: "asc" },
    { id: "dateWatched", defaultDir: "desc" },
    { id: "timeLeft", defaultDir: "desc" },
    { id: "timeWatched", defaultDir: "desc" },
];

/** What a comparator may depend on beyond the two entries. */
export interface SortContext {
    priorities: readonly string[];
    today: string;
}

const COMPARATORS: Record<SortKey, MakeCompare<WatchEntry, SortContext>> = {
    title: byName(),
    dateAdded: byNumber((e) => timeOf(e.dateAdded)),
    progress: byNumber((e, ctx) => percentOf(watchProgress(e, ctx.today))),
    rating: unsetLast((e) => e.rating),
    // the settings order decides; the direction does not apply
    priority: (_dir, ctx) => (a, b) => compareByOrder(a.priority, b.priority, ctx.priorities),
    started: unsetLast((e) => timeOf(e.dateStarted)),
    status: unsetLast((e) => statusRank(WATCH_STATUSES, e.status)),
    dateWatched: unsetLast((e) => timeOf(e.dateFinished)),
    timeLeft: byNumber((e, ctx) => remainingMinutes(e, ctx.today)),
    timeWatched: byNumber((e, ctx) => watchedMinutes(e, ctx.today)),
};

/** The order of a sort choice; the second criterion only breaks ties. An unknown key orders nothing. */
export function entryComparator(choice: SortChoice, ctx: SortContext): (a: WatchEntry, b: WatchEntry) => number {
    return choiceComparator(COMPARATORS, choice, ctx);
}
