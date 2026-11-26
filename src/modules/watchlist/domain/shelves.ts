import { compareUnsetLast } from "../../../shared/listing/listOrder";
import type { ShelfLayoutEntry, ShelfRegistry } from "../../../shared/listing/shelfLayout";
import { usedCategories } from "./category";
import { withTitleTie } from "./listSort";
import { WATCH_STATUSES, WATCH_TYPES, type WatchEntry } from "./model";

const GROUPINGS: readonly string[] = ["byType", "byStatus", "byCategory"];

/** The shelves of the card view in default order; the three groupings exclude each other. */
export const SHELF_REGISTRY: ShelfRegistry = {
    ids: ["favorites", "recentlyAdded", "recentlyWatched", "recentlyReleased", ...GROUPINGS],
    defaultOff: ["byStatus", "byCategory"],
    exclusive: [GROUPINGS],
};

export type ShelfSection =
    | { id: string; kind: "strip"; entries: WatchEntry[] }
    | { id: string; kind: "buckets"; buckets: { key: string; entries: WatchEntry[] }[] }
    | { id: "allTitles"; kind: "grid"; entries: WatchEntry[]; headed: boolean };

type Bucket = Extract<ShelfSection, { kind: "buckets" }>["buckets"][number];
type Compare = (a: WatchEntry, b: WatchEntry) => number;

const ALL_TITLES = "allTitles";
const STRIP_CAP = 10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A parsed date or timestamp in ms; 0 when empty or invalid. */
const timeOf = (date: string): number => Date.parse(date) || 0;

/** Newest first by a date, entries without one last; equal dates by title, then id. */
const newestFirst = (date: (e: WatchEntry) => number): Compare =>
    withTitleTie((a, b) => compareUnsetLast(date(a), date(b), "desc"));

const watchedAt = (e: WatchEntry): number => timeOf(e.lastWatched) || timeOf(e.dateFinished);

const isReleasedBy = (e: WatchEntry, today: string): boolean =>
    e.status !== "To be released" && DATE_RE.test(e.releaseDate) && e.releaseDate <= today;

/** Each strip from all entries, before search and filter narrow it; strips ignore the list's sort. */
const STRIPS: Record<string, (all: readonly WatchEntry[], today: string) => WatchEntry[]> = {
    favorites: (all) => all.filter((e) => e.favorite).sort(newestFirst((e) => timeOf(e.dateFavorited))),
    recentlyAdded: (all) => [...all].sort(newestFirst((e) => timeOf(e.dateAdded))).slice(0, STRIP_CAP),
    recentlyWatched: (all) =>
        all
            .filter((e) => watchedAt(e) > 0)
            .sort(newestFirst(watchedAt))
            .slice(0, STRIP_CAP),
    recentlyReleased: (all, today) =>
        all
            .filter((e) => isReleasedBy(e, today))
            .sort(withTitleTie((a, b) => b.releaseDate.localeCompare(a.releaseDate)))
            .slice(0, STRIP_CAP),
};

/** One bucket per key, in key order, each holding the entries `has` assigns to it. */
const bucketsOf = (keys: readonly string[], entries: readonly WatchEntry[], has: (e: WatchEntry, key: string) => boolean): Bucket[] =>
    keys.map((key) => ({ key, entries: entries.filter((e) => has(e, key)) }));

/** Statuses in the fixed order, then the unknown ones found, alphabetically. */
function statusKeys(entries: readonly WatchEntry[]): string[] {
    const known: readonly string[] = WATCH_STATUSES;
    const unknown = [...new Set(entries.map((e) => e.status).filter((s) => !known.includes(s)))].sort((a, b) => a.localeCompare(b));
    return [...known, ...unknown];
}

/** An entry's categories, trimmed and lower-cased; none when it has no category. */
const categoryNames = (e: WatchEntry): string[] => e.category.map((c) => c.trim().toLowerCase()).filter(Boolean);

/** Whether an entry belongs in a category bucket, ignoring case; key "" holds the entries without a category. */
const inCategory = (e: WatchEntry, key: string): boolean => {
    const names = categoryNames(e);
    return key === "" ? names.length === 0 : names.includes(key.toLowerCase());
};

/** Each grouping's buckets from the visible entries in list order; empty buckets are left out. */
const GROUPED: Record<string, (entries: readonly WatchEntry[]) => Bucket[]> = {
    byType: (entries) => bucketsOf(WATCH_TYPES, entries, (e, key) => e.type === key),
    byStatus: (entries) => bucketsOf(statusKeys(entries), entries, (e, key) => e.status === key),
    // categories alphabetically ignoring case, the entries without one last
    byCategory: (entries) => bucketsOf([...usedCategories(entries), ""], entries, inCategory),
};

/**
 * The section ids to render, in layout order: enabled strips, the first enabled grouping, or — when no grouping is
 * on — the flat grid where the first grouping stands (at the end when the layout names none).
 */
function sectionIds(layout: readonly ShelfLayoutEntry[]): string[] {
    const grouping = layout.find((e) => e.enabled && GROUPINGS.includes(e.id))?.id;
    const flatAt = grouping ? undefined : layout.find((e) => GROUPINGS.includes(e.id))?.id;
    const ids = layout.flatMap((e) => {
        if (!GROUPINGS.includes(e.id)) return e.enabled ? [e.id] : [];
        if (e.id === grouping) return [e.id];
        return e.id === flatAt ? [ALL_TITLES] : [];
    });
    return grouping || flatAt ? ids : [...ids, ALL_TITLES];
}

interface ShelfInput {
    all: readonly WatchEntry[];
    visible: ReadonlySet<string>;
    /** Visible entries in list order. */
    listed: WatchEntry[];
    today: string;
}

function section(id: string, input: ShelfInput): ShelfSection[] {
    const strip = STRIPS[id];
    if (strip) return [{ id, kind: "strip", entries: strip(input.all, input.today).filter((e) => input.visible.has(e.id)) }];
    const grouped = GROUPED[id];
    if (grouped) return [{ id, kind: "buckets", buckets: grouped(input.listed).filter((b) => b.entries.length > 0) }];
    return id === ALL_TITLES ? [{ id: ALL_TITLES, kind: "grid", entries: input.listed, headed: false }] : [];
}

const isEmpty = (s: ShelfSection): boolean => (s.kind === "buckets" ? s.buckets : s.entries).length === 0;

/**
 * The card view's sections. Strips are taken from all entries, then narrowed to `visible`; groupings and the flat
 * grid hold the visible entries in `sort` order. While `narrowed` (search or filter active) empty sections are
 * dropped. The flat grid is headed only when another section is rendered.
 */
export function buildShelves(
    all: readonly WatchEntry[],
    visible: ReadonlySet<string>,
    layout: readonly ShelfLayoutEntry[],
    sort: (a: WatchEntry, b: WatchEntry) => number,
    today: string,
    narrowed: boolean,
): ShelfSection[] {
    const input: ShelfInput = { all, visible, listed: all.filter((e) => visible.has(e.id)).sort(sort), today };
    const sections = sectionIds(layout)
        .flatMap((id) => section(id, input))
        .filter((s) => !narrowed || !isEmpty(s));
    return sections.map((s) => (s.kind === "grid" ? { ...s, headed: sections.length > 1 } : s));
}
