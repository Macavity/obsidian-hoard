/** Names the "add credit" dialog offers: every director and cast name shown on any entry. */

export type PoolField = "director" | "cast";

/** A name in the pool: `inField` titles hold it in the edited field, `total` in both fields together. */
export interface PoolName {
    name: string;
    inField: number;
    total: number;
    /** Already on the edited title (shown or staged) in the edited field. */
    present: boolean;
}

const MAX_HITS = 12;

const keyOf = (name: string): string => name.trim().toLowerCase();

interface Tally {
    name: string;
    inField: number;
    total: number;
}

function tally(all: ReadonlyArray<{ director: readonly string[]; cast: readonly string[] }>, field: PoolField): Map<string, Tally> {
    const pool = new Map<string, Tally>();
    for (const title of all) {
        for (const fieldName of ["director", "cast"] as const) {
            for (const name of new Set(title[fieldName].map((n) => n.trim()).filter(Boolean))) {
                const key = keyOf(name);
                const entry = pool.get(key) ?? { name, inField: 0, total: 0 };
                entry.total += 1;
                if (fieldName === field) entry.inField += 1;
                pool.set(key, entry);
            }
        }
    }
    return pool;
}

/**
 * The names matching `query` (substring, case ignored; all names for an empty query): names not yet `present` first,
 * then by titles in `field`, then overall, then by name; at most 12.
 */
export function searchCreditPool(
    all: ReadonlyArray<{ director: readonly string[]; cast: readonly string[] }>,
    field: PoolField,
    query: string,
    present: readonly string[],
): PoolName[] {
    const wanted = keyOf(query);
    const have = new Set(present.map(keyOf));
    return [...tally(all, field).entries()]
        .filter(([key]) => key.includes(wanted))
        .map(([key, t]) => ({ ...t, present: have.has(key) }))
        .sort((a, b) => Number(a.present) - Number(b.present) || b.inField - a.inField || b.total - a.total || a.name.localeCompare(b.name))
        .slice(0, MAX_HITS);
}

/** The staged names as stored: trimmed, no empties, no repeats (case ignored), without names `shown` already holds. */
export function normalizeAddedCredits(staged: readonly string[], shown: readonly string[]): string[] {
    const seen = new Set(shown.map(keyOf));
    const out: string[] = [];
    for (const raw of staged) {
        const name = raw.trim();
        const key = keyOf(name);
        if (!name || seen.has(key)) continue;
        seen.add(key);
        out.push(name);
    }
    return out;
}
