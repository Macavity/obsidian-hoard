import { resolveTenraiEndpoint } from "../../../shared/api/tenraiApi";
import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import { isRecord } from "../../../shared/util/isRecord";
import { CARD_SIZE_MAX, CARD_SIZE_MIN, defaultSettings } from "./defaults";
import type { ColoredName, HoardSettings, RatingTier } from "./model";
import { READ_PLATFORM_CATALOG, WATCH_PLATFORM_CATALOG } from "./platforms";

const RATING_TIER_COUNT = 5;

/** `#rgb`, `#rrggbb` (what the colour control and the defaults write), or either with alpha; any case. */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const isHexColor = (v: unknown): v is string => typeof v === "string" && HEX_COLOR.test(v);

/** The stored colour when it is a hex colour, else `fallback`. */
const readColor = (v: unknown, fallback: string): string => (isHexColor(v) ? v : fallback);

/** Each value of `fallback` replaced by what `read` makes of the stored one under the same name; unknown names are dropped. */
function readNamed<K extends string, V>(v: unknown, fallback: Record<K, V>, read: (stored: unknown, fallback: V) => V): Record<K, V> {
    const stored = isRecord(v) ? v : {};
    const out = { ...fallback };
    const isKnown = (k: string): k is K => k in fallback;
    for (const name of Object.keys(out).filter(isKnown)) {
        out[name] = read(stored[name], out[name]);
    }
    return out;
}

/** Each colour of `fallback` replaced by the stored one when that is a hex colour; unknown names are dropped. */
function readColorMap<K extends string>(v: unknown, fallback: Record<K, string>): Record<K, string> {
    return readNamed(v, fallback, readColor);
}

/** A priority with a name; a colour that is no hex colour becomes that of the default priority of the same name, else neutral. */
function readColoredName(item: unknown, defaults: readonly ColoredName[]): ColoredName | undefined {
    if (!isRecord(item)) return undefined;
    const { name } = item;
    if (typeof name !== "string" || name === "" || item.color === undefined) return undefined;
    const fallback = defaults.find((p) => p.name === name)?.color ?? NEUTRAL_COLOR;
    return { name, color: readColor(item.color, fallback) };
}

/** A platform with a trimmed name; a colour that is no hex colour becomes the catalog colour of that name, else neutral. */
function readPlatform(item: unknown, catalog: readonly ColoredName[]): ColoredName | undefined {
    if (!isRecord(item) || typeof item.name !== "string") return undefined;
    const name = item.name.trim();
    if (name === "") return undefined;
    const fallback = catalog.find((p) => p.name.toLowerCase() === name.toLowerCase())?.color ?? NEUTRAL_COLOR;
    return { name, color: readColor(item.color, fallback) };
}

/** The valid platforms of a stored list, first of each name (ignoring case); empty is a valid list. */
function readPlatforms(v: unknown, catalog: readonly ColoredName[]): ColoredName[] {
    const items: unknown[] = Array.isArray(v) ? v : [];
    const seen = new Set<string>();
    return items.flatMap((item) => {
        const p = readPlatform(item, catalog);
        if (!p || seen.has(p.name.toLowerCase())) return [];
        seen.add(p.name.toLowerCase());
        return [p];
    });
}

/** A rating tier with a label; a colour that is no hex colour becomes that of the default tier at the same place. */
function readRatingTier(item: unknown, fallback: string): RatingTier | undefined {
    if (!isRecord(item)) return undefined;
    const { label } = item;
    if (typeof label !== "string" || label === "" || item.color === undefined) return undefined;
    return { label, color: readColor(item.color, fallback) };
}

/** The valid priorities of a stored list; the default ones when none is valid. */
function readPriorities(v: unknown, fallback: ColoredName[]): ColoredName[] {
    const items: unknown[] = Array.isArray(v) ? v : [];
    const read = items.flatMap((item) => readColoredName(item, fallback) ?? []);
    return read.length > 0 ? read : fallback;
}

function readRatingTiers(v: unknown, fallback: RatingTier[]): RatingTier[] {
    const items: unknown[] = Array.isArray(v) ? v : [];
    const read = items.flatMap((item, i) => readRatingTier(item, fallback[i]?.color ?? NEUTRAL_COLOR) ?? []);
    return read.length === RATING_TIER_COUNT ? read : fallback;
}

/** The palette; an entry that is no hex colour becomes the default colour at the same place; none valid: the default palette. */
function readPalette(v: unknown, fallback: string[]): string[] {
    const items: unknown[] = Array.isArray(v) ? v : [];
    if (!items.some(isHexColor)) return fallback;
    return items.map((item, i) => readColor(item, fallback[i % fallback.length] ?? NEUTRAL_COLOR));
}

function readCardSize(v: unknown, fallback: number): number {
    const ok = typeof v === "number" && Number.isInteger(v) && v >= CARD_SIZE_MIN && v <= CARD_SIZE_MAX;
    return ok ? v : fallback;
}

/** Each kind's stored text, trimmed ('' = no category); a missing or non-text value takes the default. */
function readKindCategories<K extends string>(v: unknown, fallback: Record<K, string>): Record<K, string> {
    return readNamed(v, fallback, (stored, kind) => (typeof stored === "string" ? stored.trim() : kind));
}

/** The trimmed endpoint when it is an https address without login, query or hash; '' (Tenrai) for anything else. */
export function storedTenraiEndpoint(v: unknown): string {
    if (typeof v !== "string") return "";
    const typed = v.trim();
    return resolveTenraiEndpoint(typed, "").valid ? typed : "";
}

/** Colours, priorities, rating tiers and the season palette. */
function validateColors(r: Record<string, unknown>, d: HoardSettings) {
    return {
        statusColors: readColorMap(r.statusColors, d.statusColors),
        comicStatusColors: readColorMap(r.comicStatusColors, d.comicStatusColors),
        typeColors: readColorMap(r.typeColors, d.typeColors),
        priorities: readPriorities(r.priorities, d.priorities),
        watchPlatforms: readPlatforms(r.watchPlatforms, WATCH_PLATFORM_CATALOG),
        readPlatforms: readPlatforms(r.readPlatforms, READ_PLATFORM_CATALOG),
        ratingTiers: readRatingTiers(r.ratingTiers, d.ratingTiers),
        seasonPalette: readPalette(r.seasonPalette, d.seasonPalette),
    };
}

/** Card size, text style and badges of the grid. */
function validateCards(r: Record<string, unknown>, d: HoardSettings) {
    return {
        cardSize: readCardSize(r.cardSize, d.cardSize),
        cardSizePhone: readCardSize(r.cardSizePhone, d.cardSizePhone),
        cardTextStyle: r.cardTextStyle === "under" || r.cardTextStyle === "inside" ? r.cardTextStyle : d.cardTextStyle,
        coloredTypeBadges: typeof r.coloredTypeBadges === "boolean" ? r.coloredTypeBadges : d.coloredTypeBadges,
    };
}

/** Rating, progress, dates and folders. */
function validateBehavior(r: Record<string, unknown>, d: HoardSettings) {
    return {
        halfStarRatings: typeof r.halfStarRatings === "boolean" ? r.halfStarRatings : d.halfStarRatings,
        episodeNumbering:
            r.episodeNumbering === "absolute" || r.episodeNumbering === "per-season" ? r.episodeNumbering : d.episodeNumbering,
        autoCompleteOnLastEpisode:
            typeof r.autoCompleteOnLastEpisode === "boolean" ? r.autoCompleteOnLastEpisode : d.autoCompleteOnLastEpisode,
        setFinishDateAutomatically:
            typeof r.setFinishDateAutomatically === "boolean" ? r.setFinishDateAutomatically : d.setFinishDateAutomatically,
        dateFormat:
            r.dateFormat === "european" || r.dateFormat === "american" || r.dateFormat === "iso" ? r.dateFormat : d.dateFormat,
        autoCreateFolders: typeof r.autoCreateFolders === "boolean" ? r.autoCreateFolders : d.autoCreateFolders,
        tenraiEndpoint: storedTenraiEndpoint(r.tenraiEndpoint),
        sourceKindCategories: readKindCategories(r.sourceKindCategories, d.sourceKindCategories),
    };
}

/** Settings from stored data of unknown shape: a missing or broken value falls back to its default, field by field. */
export function validateSettings(raw: unknown): HoardSettings {
    const r = isRecord(raw) ? raw : {};
    const d = defaultSettings();
    return { ...validateColors(r, d), ...validateBehavior(r, d), ...validateCards(r, d) };
}
