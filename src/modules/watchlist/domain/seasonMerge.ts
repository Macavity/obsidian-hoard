import type { SourceSeason } from "../../../shared/api/mediaTypes";
import type { Season } from "./model";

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
 * Pairs the source's seasons with the note's: by MAL ID, else by name (case and outer spaces ignored), else a
 * generically named season of the note ("Season 2") with the source's season of that number. Name and number never
 * pair two seasons whose MAL IDs differ. Returns the pairs by note index and the source seasons left unpaired.
 */
function pairSeasons(current: readonly Season[], source: readonly SourceSeason[]): { matched: Map<number, SourceSeason>; added: SourceSeason[] } {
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
    return { matched, added };
}

/**
 * The note's seasons after a source refresh, paired as in `pairSeasons`, so a source with its own season names
 * ("Stranger Things 2") adds no second copy. The source adds missing seasons at the end, raises counts and fills empty
 * release dates and MAL IDs. It never lowers a count, removes or renames a season or touches watched and skipped
 * episodes; a season the user deleted comes back (a deliberate deviation is protected by `Seasons Locked`).
 */
export function mergeSourceSeasons(current: readonly Season[], source: readonly SourceSeason[]): Season[] {
    const { matched, added } = pairSeasons(current, source);
    return [
        ...current.map((season, index) => raise(season, matched.get(index))),
        ...added.map((s) => ({ name: s.name.trim(), episodes: s.episodes, watched: [], skipped: [], releaseDate: s.releaseDate, malId: s.malId ?? 0 })),
    ];
}

/**
 * The seasons of a locked note after a source refresh: only empty release dates and MAL IDs of paired seasons are
 * filled; list, names, counts and progress stay as the user keeps them.
 */
export function fillSeasonDates(current: readonly Season[], source: readonly SourceSeason[]): Season[] {
    const { matched } = pairSeasons(current, source);
    return current.map((season, index) => {
        const s = matched.get(index);
        return s ? { ...season, releaseDate: season.releaseDate || s.releaseDate, malId: season.malId || (s.malId ?? 0) } : { ...season };
    });
}
