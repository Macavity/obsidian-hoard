/** The label of a rating: whole stars "4★", half steps "4½★" (and "½★"). */
function ratingLabel(rating: number): string {
    const whole = Math.floor(rating);
    if (rating === whole) return `${whole}★`;
    return `${whole > 0 ? whole : ""}½★`;
}

const WHOLE_STARS = [1, 2, 3, 4, 5];

/** The rating options of the filter: 1★ to 5★, plus each half step that an entry has. */
export function ratingOptions(entries: readonly { rating: number }[]): string[] {
    const halves = entries.map((e) => e.rating).filter((r) => r > 0 && r < 5 && Number.isInteger(r * 2) && !Number.isInteger(r));
    const ratings = [...new Set([...WHOLE_STARS, ...halves])].sort((a, b) => a - b);
    return ratings.map(ratingLabel);
}
