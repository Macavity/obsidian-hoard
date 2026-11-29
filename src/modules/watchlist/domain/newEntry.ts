import { toIsoDate } from "../../../shared/domain/date";
import { safeName } from "../../../shared/domain/safeName";
import { defined } from "../../../shared/util/defined";
import type { WatchEntry, WatchType } from "./model";
import { fillWatched, isReleased, totalEpisodes, type ProgressRules } from "./progress";
import { withReleaseDate } from "./release";

export type EntryDraft = { name: string; type: WatchType } & Partial<WatchEntry>;

/** Added as Completed: every released episode ticked, the finish date stamped when the rule asks and there is something to finish. */
function completedOnAdd(e: WatchEntry, rules: ProgressRules, today: string): WatchEntry {
    const seasons = e.seasons.map((s) => (isReleased(s, today) ? fillWatched(s) : s));
    const finishable = e.type === "Movie" || totalEpisodes(e, today) > 0;
    const stamp = rules.setFinishDateAutomatically && finishable && !e.dateFinished;
    return { ...e, seasons, dateFinished: stamp ? today : e.dateFinished };
}

/**
 * A new entry from a draft. Defaults: Plan to watch, no priority, unrated, no dates; added and modified are
 * `now`. The id defaults to `<Type>/<safe name>`. Added as Completed, the entry is fully ticked and has no
 * priority; a future release date then makes it To be released, whatever status was chosen.
 */
export function newEntry(draft: EntryDraft, rules: ProgressRules, now: Date): WatchEntry {
    const stamp = now.toISOString();
    const today = toIsoDate(now);
    const base: WatchEntry = {
        id: `${draft.type}/${safeName(draft.name)}`,
        name: draft.name,
        type: draft.type,
        status: "Plan to watch",
        priority: "",
        rating: 0,
        runtime: 0,
        dateStarted: "",
        dateFinished: "",
        dateAdded: stamp,
        dateModified: stamp,
        lastWatched: "",
        favorite: false,
        dateFavorited: "",
        history: [],
        releaseDate: "",
        url: "",
        cover: "",
        category: [],
        platform: [],
        imdbId: "",
        tmdbId: 0,
        malId: 0,
        director: [],
        cast: [],
        studio: [],
        trailer: "",
        communityRating: 0,
        addedDirector: [],
        addedCast: [],
        seasons: [],
        ...defined(draft),
    };
    const entry = withReleaseDate(base.status === "Completed" ? completedOnAdd(base, rules, today) : base, base.releaseDate, today);
    // the release date wins over Completed, and only a Completed entry loses its priority
    return entry.status === "Completed" ? { ...entry, priority: "" } : entry;
}
