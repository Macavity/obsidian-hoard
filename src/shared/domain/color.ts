/** Colour of a value without a colour of its own (an unknown status, a priority no longer in the list). */
export const NEUTRAL_COLOR = "#888780";

/** The colour of a rating's tier (tier n holds ratings up to n stars, so a half star takes the tier above); neutral without one. */
export function ratingTierColor(rating: number, tiers: readonly { color: string }[]): string {
    return tiers[Math.min(5, Math.ceil(rating)) - 1]?.color ?? NEUTRAL_COLOR;
}
