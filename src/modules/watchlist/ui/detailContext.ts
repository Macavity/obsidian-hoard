// What the sections of the detail view share: the settings they read and the editor they change the entry through.

import type { LookupResult } from "../../../shared/api/lookup";
import type { TmdbCollection } from "../../../shared/api/tmdbApi";
import type { ReadonlySettings } from "../../settings/exports";
import type { WatchEntry } from "../domain/model";
import type { SourceData } from "../domain/sourceData";
import type { SourceIds, SourceKey } from "../domain/sourceKey";
import type { RefreshField, RefreshOutcome } from "../services/SourceRefreshService";

/** The settings the detail view reads. */
export type DetailSettings = Pick<ReadonlySettings, "typeColors" | "statusColors" | "coloredTypeBadges" | "priorities" | "ratingTiers" | "halfStarRatings" | "dateFormat" | "watchPlatforms">;

/** The entry a detail view shows and the one way to change it. */
export interface DetailEditor {
    /** The entry as the reader holds it now. */
    current(): WatchEntry;
    settings(): DetailSettings;
    /**
     * Saves `change` applied to the entry as it is when the save runs; saves run one after another, and the
     * view is redrawn after each.
     */
    edit(change: (e: WatchEntry) => WatchEntry): Promise<void>;
}

/**
 * The source data of the detail view: what the device cache holds for an entry, and the fetches the user or the
 * view asks for. The view only reads it; nothing here writes API data into the note.
 */
export interface DetailSources {
    /** The cached source data of `e`; undefined without a source id or before the first fetch. */
    data(e: WatchEntry): SourceData | undefined;
    /** Calls `cb` with the source key of every cache entry that changes; returns the unsubscribe. */
    onChange(cb: (key: SourceKey) => void): () => void;
    /** Fetches in the background what is due for entry `id`. */
    refreshDue(id: string): void;
    refresh(id: string, what: RefreshField): Promise<RefreshOutcome>;
}

/** The TMDB collection of a film: looked up each time a detail view opens, never cached. */
export interface DetailCollections {
    /** False without a TMDB key; every film then shows the button disabled. */
    hasKey(): boolean;
    /** The collection of the movie with these ids; at least two parts when found. */
    find(ids: SourceIds): Promise<LookupResult<TmdbCollection>>;
    /** Opens the collection dialog; `closeDetail` closes the detail view it was opened from. */
    open(collection: TmdbCollection, closeDetail: () => void): void;
}
