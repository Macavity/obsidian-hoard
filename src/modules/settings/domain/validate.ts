import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { readBoolean, readList, readOneOf, readOptionalString, readRecord } from "../../../shared/domain/read";
import { isRecord } from "../../../shared/util/isRecord";
import { CARD_SIZE_MAX, CARD_SIZE_MIN, defaultSettings } from "./defaults";
import type { ColoredName, HoardSettings, RatingTier } from "./model";

const RATING_TIER_COUNT = 5;

/** `#rgb`, `#rrggbb` (what the colour control and the defaults write), or either with alpha; any case. */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const isHexColor = (v: unknown): v is string => typeof v === "string" && HEX_COLOR.test(v);

/** The stored colour when it is a hex colour, else `fallback`. */
const readColor = (v: unknown, fallback: string): string => (isHexColor(v) ? v : fallback);

/** Each colour of `fallback` replaced by the stored one when that is a hex colour; unknown names are dropped. */
function readColorMap<K extends string>(v: unknown, fallback: Record<K, string>): Record<K, string> {
    const stored = readRecord(v);
    const out = { ...fallback };
    const isKnown = (k: string): k is K => k in fallback;
    for (const name of Object.keys(out).filter(isKnown)) {
        out[name] = readColor(stored[name], out[name]);
    }
    return out;
}

/** A priority with a name; a colour that is no hex colour becomes that of the default priority of the same name, else neutral. */
function readColoredName(item: unknown, defaults: readonly ColoredName[]): ColoredName | undefined {
    if (!isRecord(item)) return undefined;
    const name = readOptionalString(item.name);
    if (name === undefined || item.color === undefined) return undefined;
    const fallback = defaults.find((p) => p.name === name)?.color ?? NEUTRAL_COLOR;
    return { name, color: readColor(item.color, fallback) };
}

/** A rating tier with a label; a colour that is no hex colour becomes that of the default tier at the same place. */
function readRatingTier(item: unknown, fallback: string): RatingTier | undefined {
    if (!isRecord(item)) return undefined;
    const label = readOptionalString(item.label);
    if (label === undefined || item.color === undefined) return undefined;
    return { label, color: readColor(item.color, fallback) };
}

/** The valid items of a stored list; the fallback when none is valid. */
function readNonEmptyList<T>(v: unknown, readItem: (item: unknown) => T | undefined, fallback: T[]): T[] {
    const items = readList(v, readItem);
    return items.length > 0 ? items : fallback;
}

function readRatingTiers(v: unknown, fallback: RatingTier[]): RatingTier[] {
    const tiers = readList(v, (item) => item);
    const read = tiers.flatMap((item, i) => readRatingTier(item, fallback[i]?.color ?? NEUTRAL_COLOR) ?? []);
    return read.length === RATING_TIER_COUNT ? read : fallback;
}

/** The palette; an entry that is no hex colour becomes the default colour at the same place; none valid: the default palette. */
function readPalette(v: unknown, fallback: string[]): string[] {
    const items = readList(v, (item) => item);
    if (!items.some(isHexColor)) return fallback;
    return items.map((item, i) => readColor(item, fallback[i % fallback.length] ?? NEUTRAL_COLOR));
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
        priorities: readNonEmptyList(r.priorities, (item) => readColoredName(item, d.priorities), d.priorities),
        ratingTiers: readRatingTiers(r.ratingTiers, d.ratingTiers),
        seasonPalette: readPalette(r.seasonPalette, d.seasonPalette),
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
