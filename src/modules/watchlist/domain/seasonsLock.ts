/** When an edit deliberately deviates from the source's seasons, so the entry should keep its own (`Seasons Locked`). */

import type { SourceSeason } from "../../../shared/api/mediaTypes";
import type { Season } from "./model";
import type { SeasonLine } from "./seasonText";

const key = (name: string): string => name.trim().toLowerCase();

/** The sum of the source's episodes: what the add form's episodes field shows while it takes the source's seasons. */
export function sourceEpisodeTotal(seasons: readonly SourceSeason[]): number {
    return seasons.reduce((sum, s) => sum + s.episodes, 0);
}

/**
 * True when the seasons text drops or renames a season or lowers its episode count (names compared without case and
 * outer spaces). Adding seasons, raising counts and changing skipped episodes or dates are no deviation.
 */
export function seasonEditDeviates(before: readonly Season[], after: readonly SeasonLine[]): boolean {
    const counts = new Map(after.map((line) => [key(line.name), line.episodes]));
    return before.some((season) => {
        const episodes = counts.get(key(season.name));
        return episodes === undefined || episodes < season.episodes;
    });
}

/** True when the add form writes other seasons than the source's: it has some, and the episodes field no longer shows their total. */
export function addDeviates(sourceSeasons: readonly SourceSeason[], episodes: number): boolean {
    return sourceSeasons.length > 0 && episodes !== sourceEpisodeTotal(sourceSeasons);
}
