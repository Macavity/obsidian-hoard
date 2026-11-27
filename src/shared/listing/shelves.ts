import type { EntryBase } from "../domain/entry";
import { usedCategories } from "./category";
import { compareUnsetLast, timeOf, withTitleTie, type Compare } from "./listOrder";
import type { ShelfLayoutEntry, ShelfRegistry } from "./shelfLayout";

export type ShelfSection<E> =
    | { id: string; kind: "strip"; entries: E[] }
    | { id: string; kind: "buckets"; buckets: { key: string; entries: E[] }[] }
    | { id: "allTitles"; kind: "grid"; entries: E[]; headed: boolean };

/** What one list offers on its card view: the shelf registry, how each strip and each grouping is filled. */
export interface ShelfSpec<E> {
    registry: ShelfRegistry;
    /** Each strip from all entries, before search and filter narrow it; strips ignore the list's sort. */
    strips: Readonly<Record<string, (all: readonly E[], today: string) => E[]>>;
    /** Each grouping's buckets from the visible entries in list order; its ids are the shelves that exclude the flat grid. */
    groupings: Readonly<Record<string, (entries: readonly E[]) => Extract<ShelfSection<E>, { kind: "buckets" }>["buckets"]>>;
}

const ALL_TITLES = "allTitles";
const STRIP_CAP = 10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Newest first by a date, entries without one last; equal dates by title, then id. */
const newestFirst = <E extends EntryBase>(date: (e: E) => number): Compare<E> =>
    withTitleTie((a, b) => compareUnsetLast(date(a), date(b), "desc"));

/**
 * The strips every list has: favorites, recently added, recently released, and the one of recent use under `usedId`
 * (from `lastUsed`, falling back to Date Finished; an entry with neither is not on it). An entry in `upcomingStatus`
 * is not released, whatever its date says.
 */
export function commonStrips<E extends EntryBase>(usedId: string, lastUsed: (e: E) => string, upcomingStatus: string): ShelfSpec<E>["strips"] {
    const usedAt = (e: E): number => timeOf(lastUsed(e)) || timeOf(e.dateFinished);
    const isReleasedBy = (e: E, today: string): boolean => e.status !== upcomingStatus && DATE_RE.test(e.releaseDate) && e.releaseDate <= today;
    return {
        favorites: (all) => all.filter((e) => e.favorite).sort(newestFirst((e) => timeOf(e.dateFavorited))),
        recentlyAdded: (all) => [...all].sort(newestFirst((e) => timeOf(e.dateAdded))).slice(0, STRIP_CAP),
        [usedId]: (all) =>
            all
                .filter((e) => usedAt(e) > 0)
                .sort(newestFirst(usedAt))
                .slice(0, STRIP_CAP),
        recentlyReleased: (all, today) =>
            all
                .filter((e) => isReleasedBy(e, today))
                .sort(withTitleTie((a, b) => b.releaseDate.localeCompare(a.releaseDate)))
                .slice(0, STRIP_CAP),
    };
}

/** One bucket per key, in key order, each holding the entries `has` assigns to it. */
export const bucketsOf = <E>(keys: readonly string[], entries: readonly E[], has: (e: E, key: string) => boolean): { key: string; entries: E[] }[] =>
    keys.map((key) => ({ key, entries: entries.filter((e) => has(e, key)) }));

/** The By status grouping: statuses in the owner's fixed order, then the unknown ones found, alphabetically. */
export function byStatus<E extends EntryBase>(statuses: readonly string[]): ShelfSpec<E>["groupings"][string] {
    return (entries) => {
        const unknown = [...new Set(entries.map((e) => e.status).filter((s) => !statuses.includes(s)))].sort((a, b) => a.localeCompare(b));
        return bucketsOf([...statuses, ...unknown], entries, (e, key) => e.status === key);
    };
}

/** An entry's categories, trimmed and lower-cased; none when it has no category. */
const categoryNames = (e: EntryBase): string[] => e.category.map((c) => c.trim().toLowerCase()).filter(Boolean);

/** Whether an entry belongs in a category bucket, ignoring case; key "" holds the entries without a category. */
const inCategory = (e: EntryBase, key: string): boolean => {
    const names = categoryNames(e);
    return key === "" ? names.length === 0 : names.includes(key.toLowerCase());
};

/** The By Category grouping: categories alphabetically ignoring case, the entries without one last. */
export function byCategory<E extends EntryBase>(): ShelfSpec<E>["groupings"][string] {
    return (entries) => bucketsOf([...usedCategories(entries), ""], entries, inCategory);
}

/**
 * The section ids to render, in layout order: enabled strips, the first enabled grouping, or — when no grouping is
 * on — the flat grid where the first grouping stands (at the end when the layout names none).
 */
function sectionIds(layout: readonly ShelfLayoutEntry[], groupings: readonly string[]): string[] {
    const grouping = layout.find((e) => e.enabled && groupings.includes(e.id))?.id;
    const flatAt = grouping ? undefined : layout.find((e) => groupings.includes(e.id))?.id;
    const ids = layout.flatMap((e) => {
        if (!groupings.includes(e.id)) return e.enabled ? [e.id] : [];
        if (e.id === grouping) return [e.id];
        return e.id === flatAt ? [ALL_TITLES] : [];
    });
    return grouping || flatAt ? ids : [...ids, ALL_TITLES];
}

interface ShelfInput<E> {
    all: readonly E[];
    visible: ReadonlySet<string>;
    /** Visible entries in list order. */
    listed: E[];
    today: string;
}

function section<E extends EntryBase>(spec: ShelfSpec<E>, id: string, input: ShelfInput<E>): ShelfSection<E>[] {
    const strip = Object.hasOwn(spec.strips, id) ? spec.strips[id] : undefined;
    if (strip) return [{ id, kind: "strip", entries: strip(input.all, input.today).filter((e) => input.visible.has(e.id)) }];
    const grouped = Object.hasOwn(spec.groupings, id) ? spec.groupings[id] : undefined;
    if (grouped) return [{ id, kind: "buckets", buckets: grouped(input.listed).filter((b) => b.entries.length > 0) }];
    return id === ALL_TITLES ? [{ id: ALL_TITLES, kind: "grid", entries: input.listed, headed: false }] : [];
}

const isEmpty = <E>(s: ShelfSection<E>): boolean => (s.kind === "buckets" ? s.buckets : s.entries).length === 0;

/**
 * The card view's sections. Strips are taken from all entries, then narrowed to `visible`; groupings and the flat
 * grid hold the visible entries in `sort` order. While `narrowed` (search or filter active) empty sections are
 * dropped. The flat grid is headed only when another section is rendered.
 */
export function buildShelves<E extends EntryBase>(
    spec: ShelfSpec<E>,
    all: readonly E[],
    visible: ReadonlySet<string>,
    layout: readonly ShelfLayoutEntry[],
    sort: Compare<E>,
    today: string,
    narrowed: boolean,
): ShelfSection<E>[] {
    const input: ShelfInput<E> = { all, visible, listed: all.filter((e) => visible.has(e.id)).sort(sort), today };
    const groupings = Object.keys(spec.groupings);
    const sections = sectionIds(layout, groupings)
        .flatMap((id) => section(spec, id, input))
        .filter((s) => !narrowed || !isEmpty(s));
    return sections.map((s) => (s.kind === "grid" ? { ...s, headed: sections.length > 1 } : s));
}
