/** Missing source data of an entry: what is missing and what can be done about it. */

import type { ApiCheckResult } from "../api/lookup";

export type GapKind = "cover" | "totals" | "seasonDates";
/** `fillable`: asking the sources again may help; `elsewhere`: it needs a key, an id or the user's hand. */
export type GapCategory = "fillable" | "elsewhere";
export type GapSource = "tmdb" | "comicvine" | "openlibrary";
export type GapReason =
    | { kind: "never" }
    | { kind: "retry" }
    | { kind: "key"; source: GapSource }
    | { kind: "id"; source: GapSource }
    | { kind: "manual" };

export interface EntryGap {
    id: string;
    gap: GapKind;
    category: GapCategory;
    reason: GapReason;
}

/** The last answer a source gave for a cache key and field; undefined = never asked. */
export interface GapLookup<F extends string> {
    lastResult(key: string, field: F): ApiCheckResult | undefined;
}

/** Category of a reason: never/retry → fillable, else elsewhere. */
export function categoryOf(reason: GapReason): GapCategory {
    return reason.kind === "never" || reason.kind === "retry" ? "fillable" : "elsewhere";
}

/** The reason an owner's data is still missing, from the last check; `notFound` is the owner's rule for a miss. */
export function reasonOf(
    result: ApiCheckResult | undefined,
    source: GapSource,
    notFound: () => GapReason,
): GapReason {
    if (result === "transient") return { kind: "retry" };
    if (result === "nokey") return { kind: "key", source };
    if (result === "notfound") return notFound();
    return { kind: "never" };
}

/** Builds the gap of one kind with its category derived from the reason. */
export function gapOf(id: string, gap: GapKind, reason: GapReason): EntryGap {
    return { id, gap, category: categoryOf(reason), reason };
}

/** The gaps of one entry, one per missing kind and its check field, each with the reason that field's last check under `key` gives. */
export function entryGaps<F extends string>(
    id: string,
    key: string,
    cache: GapLookup<F>,
    missing: readonly (readonly [GapKind, F])[],
    source: GapSource,
    notFound: () => GapReason,
): EntryGap[] {
    return missing.map(([kind, field]) => gapOf(id, kind, reasonOf(cache.lastResult(key, field), source, notFound)));
}

/** Only the gaps of one category. */
export function gapsIn(gaps: readonly EntryGap[], category: GapCategory): EntryGap[] {
    return gaps.filter((g) => g.category === category);
}

/** Distinct entry ids, in order. */
export function gapIds(gaps: readonly EntryGap[]): string[] {
    return [...new Set(gaps.map((g) => g.id))];
}
