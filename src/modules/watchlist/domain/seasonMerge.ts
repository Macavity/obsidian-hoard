import type { SourceSeason } from "../../../shared/api/mediaTypes";
import type { Season } from "./model";

const key = (name: string): string => name.trim().toLowerCase();

/** The number in a generic season name ("Season 2", "Staffel 2", "Book 2"); 0 for any other name. */
function numberOf(name: string): number {
    const match = /^\S+\s+(\d+)$/.exec(name.trim());
    return match ? Number(match[1]) : 0;
}

/** A season of the note after the source's: count only raised, an empty date filled, progress untouched. */
function raise(season: Season, source: SourceSeason | undefined): Season {
    if (!source) return { ...season };
    return {
        ...season,
        episodes: Math.max(season.episodes, source.episodes),
        releaseDate: season.releaseDate || source.releaseDate,
    };
}

/**
 * The note's seasons after a source refresh. A season matches by name (case and outer spaces ignored), else a
 * generically named season of the note ("Season 2") matches the source's season of that number, so a source with
 * its own season names ("Stranger Things 2") adds no second copy. The source adds missing seasons at the end, raises
 * counts and fills empty release dates. It never lowers a count, removes or renames a season or touches watched and
 * skipped episodes.
 */
export function mergeSourceSeasons(current: readonly Season[], source: readonly SourceSeason[]): Season[] {
    const matched = new Map<number, SourceSeason>();
    const free = (test: (season: Season) => boolean): number => current.findIndex((season, index) => !matched.has(index) && test(season));
    const pair = (rest: readonly SourceSeason[], indexOf: (s: SourceSeason) => number): SourceSeason[] =>
        rest.filter((s) => {
            const index = indexOf(s);
            if (index >= 0) matched.set(index, s);
            return index < 0;
        });
    const unnamed = pair(source, (s) => free((season) => key(season.name) === key(s.name)));
    const added = pair(unnamed, (s) => (s.number > 0 ? free((season) => numberOf(season.name) === s.number) : -1));
    return [
        ...current.map((season, index) => raise(season, matched.get(index))),
        ...added.map((s) => ({ name: s.name.trim(), episodes: s.episodes, watched: [], skipped: [], releaseDate: s.releaseDate, malId: s.malId ?? 0 })),
    ];
}
