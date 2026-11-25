import type { SourceSeason } from "../../../shared/api/mediaTypes";
import type { Season } from "./model";

const key = (name: string): string => name.trim().toLowerCase();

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
 * The note's seasons after a source refresh. Seasons match by name (case and outer spaces ignored); the source
 * adds missing seasons at the end, raises counts and fills empty release dates. It never lowers a count, removes a
 * season or touches watched and skipped episodes.
 */
export function mergeSourceSeasons(current: readonly Season[], source: readonly SourceSeason[]): Season[] {
    const byName = new Map(source.map((s) => [key(s.name), s]));
    const known = new Set(current.map((s) => key(s.name)));
    const added = source
        .filter((s) => !known.has(key(s.name)))
        .map((s) => ({ name: s.name.trim(), episodes: s.episodes, watched: [], skipped: [], releaseDate: s.releaseDate }));
    return [...current.map((s) => raise(s, byName.get(key(s.name)))), ...added];
}
