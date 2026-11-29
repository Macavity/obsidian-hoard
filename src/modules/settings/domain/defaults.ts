import { SOURCE_KINDS, type SourceKind } from "../../../shared/api/comicTypes";
import type { HoardSettings, ReadonlySettings } from "./model";

/** Lowest and highest card size step. */
export const CARD_SIZE_MIN = -3;
export const CARD_SIZE_MAX = 3;

/** The shipped settings as a fresh object that shares nothing with any other call. */
export function defaultSettings(): HoardSettings {
    return {
        statusColors: {
            "Watching": "#1D9E75",
            "Plan to watch": "#00A9A5",
            "Completed": "#378ADD",
            "To be released": "#E8873A",
            "Dropped": "#E24B4A",
        },
        comicStatusColors: {
            "Reading": "#1D9E75",
            "Plan to read": "#00A9A5",
            "Completed": "#378ADD",
            "To be released": "#E8873A",
            "Dropped": "#E24B4A",
        },
        typeColors: { Movie: "#378ADD", Series: "#BA7517", Anime: "#1D9E75", Comics: "#7F77DD", Books: "#8A8A7A" },
        priorities: [
            { name: "Low", color: "#888780" },
            { name: "Medium", color: "#3b82f6" },
            { name: "High", color: "#E24B4A" },
        ],
        watchPlatforms: [],
        readPlatforms: [],
        ratingTiers: [
            { label: "Poor", color: "#E24B4A" },
            { label: "Fair", color: "#E28C3C" },
            { label: "Good", color: "#378ADD" },
            { label: "Great", color: "#1D9E75" },
            { label: "Masterpiece", color: "#7F77DD" },
        ],
        seasonPalette: ["#1D9E75", "#BA7517", "#378ADD", "#7F77DD", "#D85A30", "#D4537E", "#639922", "#888780"],
        halfStarRatings: false,
        episodeNumbering: "absolute",
        autoCompleteOnLastEpisode: true,
        setFinishDateAutomatically: false,
        dateFormat: "european",
        cardSize: 0,
        cardSizePhone: 0,
        cardTextStyle: "under",
        coloredTypeBadges: true,
        autoCreateFolders: false,
        tenraiEndpoint: "",
        sourceKindCategories: sameNameCategories(),
    };
}

/** Each source kind maps to the category of the same name. */
function sameNameCategories(): Record<SourceKind, string> {
    const map = {} as Record<SourceKind, string>;
    for (const kind of SOURCE_KINDS) map[kind] = kind;
    return map;
}

export const DEFAULT_SETTINGS: ReadonlySettings = defaultSettings();

const isSettingKey = (k: string): k is keyof HoardSettings => k in DEFAULT_SETTINGS;

/** The keys of the `hoard:` block: every setting syncs. */
export const SHARED_SETTING_KEYS: readonly (keyof HoardSettings)[] = Object.keys(DEFAULT_SETTINGS).filter(isSettingKey);
