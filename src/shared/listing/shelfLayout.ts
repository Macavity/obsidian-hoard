/** One shelf of a list's Rows layout. */
export interface ShelfLayoutEntry {
    id: string;
    enabled: boolean;
}

/** What a list offers: all shelf ids in default order, the ones off by default, and groups of which only one may be on. */
export interface ShelfRegistry {
    ids: readonly string[];
    defaultOff: readonly string[];
    exclusive: readonly (readonly string[])[];
}

/** True when the two ids are different members of one exclusive group. */
function excludes(a: string, b: string, registry: ShelfRegistry): boolean {
    return a !== b && registry.exclusive.some((group) => group.includes(a) && group.includes(b));
}

/** Something stored that names a shelf. Only the id is checked; `enabled` is read as "not false". */
const isShelfEntry = (v: unknown): v is { id: string; enabled?: unknown } =>
    typeof v === "object" && v !== null && "id" in v && typeof v.id === "string";

/** The stored entries naming a registered shelf, first occurrence each; on unless stored as `false`. */
function storedShelves(stored: unknown, registry: ShelfRegistry): ShelfLayoutEntry[] {
    const entries: unknown[] = Array.isArray(stored) ? stored : [];
    return entries
        .filter(isShelfEntry)
        .filter((entry) => registry.ids.includes(entry.id))
        .filter((entry, i, all) => all.findIndex((other) => other.id === entry.id) === i)
        .map((entry) => ({ id: entry.id, enabled: entry.enabled !== false }));
}

/** Appends missing shelves in registry order; off when in `defaultOff` or when the layout so far holds any member of its exclusive group, so an update never switches a grouping on by itself. */
function withMissingShelves(layout: ShelfLayoutEntry[], registry: ShelfRegistry): ShelfLayoutEntry[] {
    return registry.ids.reduce((built, id) => {
        if (built.some((entry) => entry.id === id)) return built;
        const excluded = built.some((entry) => excludes(entry.id, id, registry));
        return [...built, { id, enabled: !registry.defaultOff.includes(id) && !excluded }];
    }, layout);
}

/** Switches an entry off when an earlier enabled one excludes it. */
function oneEnabledPerGroup(layout: ShelfLayoutEntry[], registry: ShelfRegistry): ShelfLayoutEntry[] {
    return layout.reduce<ShelfLayoutEntry[]>((kept, entry) => {
        const beaten = kept.some((earlier) => earlier.enabled && excludes(earlier.id, entry.id, registry));
        return [...kept, { id: entry.id, enabled: entry.enabled && !beaten }];
    }, []);
}

/** A valid layout from whatever was stored. Always returns new objects. */
export function normalizeShelfLayout(stored: unknown, registry: ShelfRegistry): ShelfLayoutEntry[] {
    return oneEnabledPerGroup(withMissingShelves(storedShelves(stored, registry), registry), registry);
}

/** Switches a shelf; turning one on switches the other members of its exclusive group off. */
export function toggleShelf(
    layout: readonly ShelfLayoutEntry[],
    id: string,
    on: boolean,
    registry: ShelfRegistry,
): ShelfLayoutEntry[] {
    return layout.map((entry) => {
        if (entry.id === id) return { id: entry.id, enabled: on };
        return { id: entry.id, enabled: entry.enabled && !(on && excludes(id, entry.id, registry)) };
    });
}

/** Moves a shelf one place; at an end (or for an unknown id) the layout stays as it is. */
export function moveShelf(layout: readonly ShelfLayoutEntry[], id: string, by: -1 | 1): ShelfLayoutEntry[] {
    const copy = layout.map((entry) => ({ ...entry }));
    const from = copy.findIndex((entry) => entry.id === id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= copy.length) return copy;
    const moved = copy[from];
    const other = copy[to];
    if (!moved || !other) return copy;
    copy[from] = other;
    copy[to] = moved;
    return copy;
}
