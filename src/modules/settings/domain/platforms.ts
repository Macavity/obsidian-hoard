import { NEUTRAL_COLOR } from "../../../shared/domain/color";
import type { ColoredName } from "./model";

/** Platforms offered for watching, with brand colours; a colour that is not certain stays neutral. */
export const WATCH_PLATFORM_CATALOG: readonly ColoredName[] = [
    { name: "Netflix", color: "#E50914" },
    { name: "Prime Video", color: "#00A8E1" },
    { name: "Disney+", color: "#113CCF" },
    { name: "Apple TV+", color: "#8E8E93" },
    { name: "WOW", color: NEUTRAL_COLOR },
    { name: "Joyn", color: NEUTRAL_COLOR },
    { name: "RTL+", color: NEUTRAL_COLOR },
    { name: "Paramount+", color: "#0064FF" },
    { name: "Crunchyroll", color: "#F47521" },
    { name: "YouTube", color: "#FF0000" },
    { name: "Physical media", color: NEUTRAL_COLOR },
];

/** Platforms offered for reading, with brand colours; a colour that is not certain stays neutral. */
export const READ_PLATFORM_CATALOG: readonly ColoredName[] = [
    { name: "Kindle", color: "#FF9900" },
    { name: "Webtoon", color: "#00DC64" },
    { name: "Manga Plus", color: NEUTRAL_COLOR },
    { name: "Tapas", color: NEUTRAL_COLOR },
    { name: "K Manga", color: NEUTRAL_COLOR },
    { name: "Shonen Jump", color: NEUTRAL_COLOR },
    { name: "Print", color: NEUTRAL_COLOR },
];

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Whether `list` holds a platform of that name, ignoring case. */
export function hasPlatform(list: readonly ColoredName[], name: string): boolean {
    return list.some((p) => same(p.name, name));
}

/** `item` appended when `on` and not yet there; every platform of its name removed when off. */
export function togglePlatform(list: readonly ColoredName[], item: ColoredName, on: boolean): ColoredName[] {
    if (!on) return list.filter((p) => !same(p.name, item.name));
    return hasPlatform(list, item.name) ? [...list] : [...list, { ...item }];
}

/** `list` plus the platform with the trimmed `name` (the catalog's spelling on a case-insensitive hit); "empty" or "exists" when that cannot be. */
export function addPlatform(list: readonly ColoredName[], name: string, color: string, catalog: readonly ColoredName[]): ColoredName[] | "empty" | "exists" {
    const trimmed = name.trim();
    if (trimmed === "") return "empty";
    if (hasPlatform(list, trimmed)) return "exists";
    const known = catalog.find((c) => same(c.name, trimmed));
    return [...list, { name: known?.name ?? trimmed, color }];
}
