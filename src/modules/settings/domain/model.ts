import type { SourceKind } from "../../../shared/api/comicTypes";
import type { DateFormat } from "../../../shared/domain/date";
import type { DeepReadonly } from "../../../shared/domain/deepReadonly";
import type { TypeFolder } from "../../../shared/storage/VaultLayout";

/** The fixed watch statuses; only their colour is a setting. */
export type StatusName = "Watching" | "Plan to watch" | "Completed" | "To be released" | "Dropped";

/** The fixed comic statuses; only their colour is a setting. */
export type ComicStatusName = "Reading" | "Plan to read" | "Completed" | "To be released" | "Dropped";

/** A user-defined value with its colour, e.g. a priority. */
export interface ColoredName {
    name: string;
    color: string;
}

/** One of the five rating tiers (1 to 5 stars). */
export interface RatingTier {
    label: string;
    color: string;
}

export type EpisodeNumbering = "absolute" | "per-season";
export type CardTextStyle = "under" | "inside";

/** Every setting of the plugin; all of them sync through the `hoard:` block of the base file. */
export interface HoardSettings {
    statusColors: Record<StatusName, string>;
    comicStatusColors: Record<ComicStatusName, string>;
    typeColors: Record<TypeFolder, string>;
    priorities: ColoredName[];
    /** Platforms entries are watched on; seeded from the catalog or added by hand. */
    watchPlatforms: ColoredName[];
    /** Platforms entries are read on. */
    readPlatforms: ColoredName[];
    /** Always five, one per star. */
    ratingTiers: RatingTier[];
    seasonPalette: string[];
    halfStarRatings: boolean;
    episodeNumbering: EpisodeNumbering;
    autoCompleteOnLastEpisode: boolean;
    setFinishDateAutomatically: boolean;
    dateFormat: DateFormat;
    /** Card size step on desktop and tablet, -3..3. */
    cardSize: number;
    /** Card size step on the phone, -3..3. */
    cardSizePhone: number;
    cardTextStyle: CardTextStyle;
    coloredTypeBadges: boolean;
    autoCreateFolders: boolean;
    /** Own Jikan-compatible endpoint for anime data; '' = Tenrai. Never holds a login: the key is a secret. */
    tenraiEndpoint: string;
    /** The category a comic added from a source starts with, per source kind; '' = none. */
    sourceKindCategories: Record<SourceKind, string>;
}

/** The settings as everyone but the settings service sees them: the live values, not to be changed in place. */
export type ReadonlySettings = DeepReadonly<HoardSettings>;
