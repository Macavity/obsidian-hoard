/** What a run did to the missing data it was asked to fill. */

import type { EntryGap } from "../domain/gaps";

export interface GapsOutcome {
    filled: number;
    elsewhere: number;
    open: number;
}

const keyOf = (g: EntryGap): string => `${g.gap}\u0000${g.id}`;

/**
 * Gaps of `ids` before and after a run: each gap that was fillable before counts once, as filled (gone), elsewhere
 * (now needs a key, an id or the user's hand) or open (still fillable). Gaps that were not fillable before, or that
 * appeared during the run, are not the run's doing and are left out.
 */
export function diffGaps(before: readonly EntryGap[], after: readonly EntryGap[], ids: readonly string[]): GapsOutcome {
    const asked = new Set(ids);
    const now = new Map(after.map((g) => [keyOf(g), g]));
    const outcome: GapsOutcome = { filled: 0, elsewhere: 0, open: 0 };
    for (const g of before) {
        if (g.category !== "fillable" || !asked.has(g.id)) continue;
        const later = now.get(keyOf(g));
        if (!later) outcome.filled++;
        else if (later.category === "elsewhere") outcome.elsewhere++;
        else outcome.open++;
    }
    return outcome;
}
