import type { AnimeLink, AnimeRelations, MediaDetails, SourceSeason } from "../../../shared/api/mediaTypes";

/**
 * On MyAnimeList each season (often each cour) of an anime is its own entry, linked by prequel and sequel. The note
 * of the first part (the root) follows that chain and shows every part as a season; any other note keeps its one.
 */

/** Links of the chain a root note follows at most, itself included. */
export const MAX_CHAIN = 15;

const SEASON_MEDIA = new Set(["TV", "ONA"]);

/** Whether an entry of this MAL type is a season; a type the source did not give counts as one (cautious for `isRoot`). */
const isSeasonMedia = (mediaType: string): boolean => mediaType === "" || SEASON_MEDIA.has(mediaType);

/** A TV or ONA entry with no TV or ONA prequel; undefined (no relations known) is no root. */
export function isRoot(a: AnimeRelations | undefined): boolean {
    return a !== undefined && SEASON_MEDIA.has(a.mediaType) && !a.prequels.some((p) => isSeasonMedia(p.mediaType));
}

/**
 * The link the chain goes on with: the first TV or ONA sequel, else the first of any type (a film between two
 * seasons leads on to the next one).
 */
export function nextLink(a: AnimeRelations | undefined): AnimeLink | undefined {
    return a?.sequels.find((s) => SEASON_MEDIA.has(s.mediaType)) ?? a?.sequels[0];
}

/**
 * The seasons of a walked chain, root first: every TV or ONA link is `Season N` by its position among them. A link
 * without episode count is left out but keeps its number, so the later seasons keep theirs once it is known.
 */
export function chainSeasons(links: readonly MediaDetails[]): SourceSeason[] {
    let number = 0;
    return links.flatMap((link) => {
        if (!SEASON_MEDIA.has(link.anime?.mediaType ?? "")) return [];
        number += 1;
        const own = link.seasons[0];
        return own ? [{ number, name: `Season ${number}`, episodes: own.episodes, releaseDate: own.releaseDate, malId: link.malId }] : [];
    });
}
