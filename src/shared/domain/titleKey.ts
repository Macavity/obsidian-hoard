/** Punctuation of the common scripts; letters and digits of any script stay, so CJK titles still compare. */
const PUNCTUATION =
    /[!-/:-@[-`{-~\u00a1-\u00bf\u00d7\u00f7\u2010-\u205e\u2212\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]+/g;

/** Comparable title: accents and punctuation gone, spaces collapsed, lower case; articles stay. '' when nothing is left. */
export function titleKey(title: string): string {
    return title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(PUNCTUATION, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}
