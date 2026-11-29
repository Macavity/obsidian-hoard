import type { SourceSeason } from "../../../shared/api/mediaTypes";
import type { Season } from "./model";

/** Which of the source's missing seasons a merge adds (see `mergeSourceSeasons`). */
export type SeasonAppend = "all" | "later" | "none";

const key = (name: string): string => name.trim().toLowerCase();

/** The number in a generic season name ("Season 2", "Staffel 2", "Book 2"); 0 for any other name. */
function numberOf(name: string): number {
    const match = /^\S+\s+(\d+)$/.exec(name.trim());
    return match ? Number(match[1]) : 0;
}

/** A season of the note after the source's: count only raised, an empty date and MAL ID filled, progress untouched. */
function raise(season: Season, source: SourceSeason | undefined): Season {
    if (!source) return { ...season };
    return {
        ...season,
        episodes: Math.max(season.episodes, source.episodes),
        releaseDate: season.releaseDate || source.releaseDate,
        malId: season.malId || (source.malId ?? 0),
    };
}

/** Two seasons that both name a MAL ID are different parts unless the ids agree. */
const sameOrUnknownPart = (season: Season, source: SourceSeason): boolean =>
    !season.malId || !source.malId || season.malId === source.malId;

/**
 * The note's seasons after a source refresh. A season matches by MAL ID, else by name (case and outer spaces
 * ignored), else a generically named season of the note ("Season 2") matches the source's season of that number;
 * name and number never pair two seasons whose MAL IDs differ, so a source with
 * its own season names ("Stranger Things 2") adds no second copy. The source adds missing seasons at the end, raises
 * counts and fills empty release dates and MAL IDs. It never lowers a count, removes or renames a season or touches watched and
 * skipped episodes. `append` says which missing seasons are added: `all`; `later`, only those numbered after the note's
 * last one (the highest number matched, at least the note's count), so a season the user deleted from the middle or
 * front is not added back, and none at all while a matched season of the note holds more episodes than the source's
 * (the user combined seasons, "Season 1: 52" for all of them: appending would count episodes twice); `none`, so only
 * the matched seasons are filled.
 */
export function mergeSourceSeasons(current: readonly Season[], source: readonly SourceSeason[], append: SeasonAppend = "all"): Season[] {
    const matched = new Map<number, SourceSeason>();
    const free = (test: (season: Season) => boolean): number => current.findIndex((season, index) => !matched.has(index) && test(season));
    const pair = (rest: readonly SourceSeason[], indexOf: (s: SourceSeason) => number): SourceSeason[] =>
        rest.filter((s) => {
            const index = indexOf(s);
            if (index >= 0) matched.set(index, s);
            return index < 0;
        });
    const byId = pair(source, (s) => (s.malId ? free((season) => season.malId === s.malId) : -1));
    const unnamed = pair(byId, (s) => free((season) => sameOrUnknownPart(season, s) && key(season.name) === key(s.name)));
    const added = pair(unnamed, (s) =>
        s.number > 0 ? free((season) => sameOrUnknownPart(season, s) && numberOf(season.name) === s.number) : -1,
    );
    const last = Math.max(current.length, ...[...matched.values()].map((s) => s.number));
    const combined = [...matched].some(([index, s]) => (current[index]?.episodes ?? 0) > s.episodes);
    const later = append === "later" && !combined;
    const appended = append === "all" ? added : added.filter((s) => later && s.number > last);
    return [
        ...current.map((season, index) => raise(season, matched.get(index))),
        ...appended.map((s) => ({ name: s.name.trim(), episodes: s.episodes, watched: [], skipped: [], releaseDate: s.releaseDate, malId: s.malId ?? 0 })),
    ];
}
