// Pure check: a `button.hoard-*` rule that sets padding must carry `:not(.clickable-icon)` on its button compound.
// Obsidian's `.is-tablet button:not(.clickable-icon)` (specificity 0,2,1) sets padding on every other button;
// `button.hoard-x` (0,1,1) loses to it, `button.hoard-x:not(.clickable-icon)` ties and wins by load order.

const PADDING = /(^|[;\s])padding(-[a-z-]+)?\s*:/;
const GUARD = ":not(.clickable-icon)";

/** Splits at `sep` (a regex matching one character) outside parentheses. */
function splitOutsideParens(text, sep) {
    const parts = [];
    let depth = 0;
    let current = "";
    for (const ch of text) {
        if (ch === "(") depth++;
        if (ch === ")") depth--;
        if (depth === 0 && sep.test(ch)) {
            parts.push(current);
            current = "";
        } else {
            current += ch;
        }
    }
    parts.push(current);
    return parts;
}

/** True when the selector has a `button.hoard-*` compound without the guard. */
function isUnguarded(selector) {
    const compounds = splitOutsideParens(selector, /[\s>+~]/).filter(Boolean);
    return compounds.some((c) => c.startsWith("button.hoard-") && !c.includes(GUARD));
}

/** Every selector (trimmed, one per list item) of a rule that sets padding on an unguarded `button.hoard-*`. */
export function unguardedButtonSelectors(css) {
    const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const out = [];
    // innermost blocks only: the text before `{` is the selector, also inside @media
    for (const [, selectorText, body] of noComments.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        if (!PADDING.test(body)) continue;
        for (const selector of splitOutsideParens(selectorText, /,/).map((s) => s.trim())) {
            if (isUnguarded(selector)) out.push(selector);
        }
    }
    return out;
}
