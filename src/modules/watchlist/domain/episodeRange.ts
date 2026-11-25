/** Upper bound for any episode number and episode count; guards range expansion against absurd input. */
export const MAX_EPISODE = 10_000;

const ENTRY = /^(\d+)(?:\s*-\s*(\d+))?$/;

/** Numbers `from..to`, at most up to MAX_EPISODE, so typed input cannot expand without bound; empty for a backwards range. */
export function numbersBetween(from: number, to: number): number[] {
    const end = Math.min(to, MAX_EPISODE);
    return from <= end ? Array.from({ length: end - from + 1 }, (_, k) => from + k) : [];
}

/** Sorted and without duplicates. */
export function sortedUnique(nums: readonly number[]): number[] {
    return [...new Set(nums)].sort((a, b) => a - b);
}

/** The numbers of one entry (`n` or `a-b`), or undefined when it is unreadable, backwards or above the limit. */
function readEntry(entry: string): number[] | undefined {
    const m = ENTRY.exec(entry);
    if (!m?.[1]) return undefined;
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from > to || to > MAX_EPISODE) return undefined;
    return numbersBetween(from, to);
}

/**
 * A range text such as `1-4, 7` as sorted, unique numbers. Strict: one unreadable entry, a backwards range
 * or a number above MAX_EPISODE makes the whole text unreadable (undefined). An empty text is no episodes.
 */
export function parseRange(text: string): number[] | undefined {
    const out: number[] = [];
    for (const entry of text.split(",").map((e) => e.trim()).filter(Boolean)) {
        const nums = readEntry(entry);
        if (!nums) return undefined;
        out.push(...nums);
    }
    return sortedUnique(out);
}

/** Runs of consecutive numbers as `[first, last]`, after sorting and deduping. */
function runsOf(nums: readonly number[]): [first: number, last: number][] {
    const runs: [number, number][] = [];
    for (const n of sortedUnique(nums)) {
        const run = runs[runs.length - 1];
        if (run && run[1] + 1 === n) run[1] = n;
        else runs.push([n, n]);
    }
    return runs;
}

/** Joins the runs of `nums` as `a-b` or `n` with `separator`. */
export function joinRuns(nums: readonly number[], separator: string): string {
    return runsOf(nums)
        .map(([first, last]) => (first === last ? String(first) : `${first}-${last}`))
        .join(separator);
}

/** The canonical range text: sorted, unique, runs as `a-b`, entries joined with `, `. */
export function formatRange(nums: readonly number[]): string {
    return joinRuns(nums, ", ");
}
