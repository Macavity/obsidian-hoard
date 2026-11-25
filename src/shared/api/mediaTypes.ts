import type { ApiSource } from './apiError';

/** What a source says about a title. Empty means `''`, `0` or `[]`. */
export type MediaKind = 'movie' | 'series' | 'anime';
export type RatingKind = 'imdb' | 'rt' | 'mal';
export interface SourceRating { kind: RatingKind; value: number; votes: number }
export interface SourceSeason { name: string; episodes: number; releaseDate: string }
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
export interface MediaDetails extends MediaHit {
    url: string;
    runtime: number;
    seasons: SourceSeason[];
    director: string[];
    cast: string[];
    studio: string[];
    trailerUrl: string;
    ratings: SourceRating[];
}
