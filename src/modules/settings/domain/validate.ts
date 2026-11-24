import { readBoolean, readList, readOneOf, readOptionalString, readRecord } from "../../../shared/domain/read";
import { isRecord } from "../../../shared/util/isRecord";
import { CARD_SIZE_MAX, CARD_SIZE_MIN, defaultSettings } from "./defaults";
import type { ColoredName, HoardSettings, RatingTier } from "./model";

const RATING_TIER_COUNT = 5;

/** Each colour of `fallback` replaced by the stored one when that is a non-empty string; unknown names are dropped. */
function readColorMap<K extends string>(v: unknown, fallback: Record<K, string>): Record<K, string> {
    const stored = readRecord(v);
    const out = { ...fallback };
    const isKnown = (k: string): k is K => k in fallback;
    for (const name of Object.keys(out).filter(isKnown)) {
        out[name] = readOptionalString(stored[name]) ?? out[name];
    }
    return out;
}

function readColoredName(item: unknown): ColoredName | undefined {
    if (!isRecord(item)) return undefined;
    const name = readOptionalString(item.name);
    const color = readOptionalString(item.color);
    return name !== undefined && color !== undefined ? { name, color } : undefined;
}

function readRatingTier(item: unknown): RatingTier | undefined {
    if (!isRecord(item)) return undefined;
    const label = readOptionalString(item.label);
    const color = readOptionalString(item.color);
    return label !== undefined && color !== undefined ? { label, color } : undefined;
}

/** The valid items of a stored list; the fallback when none is valid. */
function readNonEmptyList<T>(v: unknown, readItem: (item: unknown) => T | undefined, fallback: T[]): T[] {
    const items = readList(v, readItem);
    return items.length > 0 ? items : fallback;
}

function readRatingTiers(v: unknown, fallback: RatingTier[]): RatingTier[] {
    const tiers = readList(v, readRatingTier);
    return tiers.length === RATING_TIER_COUNT ? tiers : fallback;
}

function readCardSize(v: unknown, fallback: number): number {
    const ok = typeof v === "number" && Number.isInteger(v) && v >= CARD_SIZE_MIN && v <= CARD_SIZE_MAX;
    return ok ? v : fallback;
}

/** Settings from stored data of unknown shape: a missing or broken value falls back to its default, field by field. */
export function validateSettings(raw: unknown): HoardSettings {
    const r = readRecord(raw);
    const d = defaultSettings();
    return {
        statusColors: readColorMap(r.statusColors, d.statusColors),
        typeColors: readColorMap(r.typeColors, d.typeColors),
        priorities: readNonEmptyList(r.priorities, readColoredName, d.priorities),
        ratingTiers: readRatingTiers(r.ratingTiers, d.ratingTiers),
        seasonPalette: readNonEmptyList(r.seasonPalette, readOptionalString, d.seasonPalette),
        halfStarRatings: readBoolean(r.halfStarRatings, d.halfStarRatings),
        episodeNumbering: readOneOf(r.episodeNumbering, ["absolute", "per-season"], d.episodeNumbering),
        autoCompleteOnLastEpisode: readBoolean(r.autoCompleteOnLastEpisode, d.autoCompleteOnLastEpisode),
        setFinishDateAutomatically: readBoolean(r.setFinishDateAutomatically, d.setFinishDateAutomatically),
        dateFormat: readOneOf(r.dateFormat, ["european", "american", "iso"], d.dateFormat),
        cardSize: readCardSize(r.cardSize, d.cardSize),
        cardSizePhone: readCardSize(r.cardSizePhone, d.cardSizePhone),
        cardTextStyle: readOneOf(r.cardTextStyle, ["under", "inside"], d.cardTextStyle),
        coloredTypeBadges: readBoolean(r.coloredTypeBadges, d.coloredTypeBadges),
        autoCreateFolders: readBoolean(r.autoCreateFolders, d.autoCreateFolders),
    };
}
