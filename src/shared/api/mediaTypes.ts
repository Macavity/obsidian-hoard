import type { ApiSource } from './apiError';

/** What a source says about a title. Empty means `''`, `0` or `[]`. */
export type MediaKind = 'movie' | 'series' | 'anime';
export type RatingKind = 'imdb' | 'rt' | 'mal';
export interface SourceRating { kind: RatingKind; value: number; votes: number }
/** `number` is the season's number at the source (1 = first), which holds when sources name a season differently. */
export interface SourceSeason {
    number: number;
    name: string;
    episodes: number;
    releaseDate: string;
    /** MyAnimeList id of the anime entry this season is. */
    malId?: number;
}
export interface MediaHit {
    source: ApiSource;
    kind: MediaKind;
    imdbId: string;
    tmdbId: number;
    malId: number;
    title: string;
    releaseDate: string;
    posterUrl: string;
}
/** A related MyAnimeList anime; `mediaType` is MAL's (`TV`, `ONA`, `Movie`, `OVA` …), '' when not given. */
export interface AnimeLink { malId: number; mediaType: string }
/** Where an anime entry stands among its parts on MyAnimeList. */
export interface AnimeRelations { mediaType: string; prequels: AnimeLink[]; sequels: AnimeLink[] }
export interface MediaDetails extends MediaHit {
    url: string;
    runtime: number;
    seasons: SourceSeason[];
    director: string[];
    cast: string[];
    studio: string[];
    trailerUrl: string;
    ratings: SourceRating[];
    /** Anime only (Tenrai): the entry's MAL type and its prequels and sequels. */
    anime?: AnimeRelations;
    /** The anime chain broke off at a failed link: the seasons are the parts before it. */
    partialSeasons?: true;
    /** Sources that failed while this record was composed: a field they deliver may be empty though the title has it. */
    failed?: readonly ApiSource[];
    /** The source the seasons came from (absent without seasons); a failure ranked above it puts them in doubt. */
    seasonsSource?: ApiSource;
}
