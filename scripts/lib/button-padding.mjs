// Pure check: a hoard button rule (`button` with a `.hoard-*` class) that sets padding must carry
// `:not(.clickable-icon)` on its button compound.
// Obsidian's `.is-tablet button:not(.clickable-icon)` (specificity 0,2,1) sets padding on every other button;
// `button.hoard-x` (0,1,1) loses to it, `button.hoard-x:not(.clickable-icon)` ties and wins by load order.
// A guarded rule sets padding only: its raised specificity would also beat the component rules that size the button.

const PADDING_PROPERTY = /^padding(-[a-z-]+)?$/;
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

/** The property names a declaration block sets. */
function properties(body) {
    return body
        .split(";")
        .map((d) => d.split(":")[0].trim())
        .filter(Boolean);
}

/** The compounds of a selector that are a `button` with a hoard class anywhere in them. */
function buttonCompounds(selector) {
    return splitOutsideParens(selector, /[\s>+~]/).filter((c) => /^button(?![\w-])/.test(c) && c.includes(".hoard-"));
}

/**
 * Every selector (trimmed, one per list item) that breaks the rule, with its reason: `unguarded` is a hoard button
 * without the guard in a block that sets padding, `guarded-extra` a guarded one in a block that sets anything besides
 * padding. Innermost blocks only: nested CSS is not read (stylelint forbids it).
 */
export function buttonPaddingViolations(css) {
    const noComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const out = [];
    // innermost blocks only: the text before `{` is the selector, also inside @media
    for (const [, selectorText, body] of noComments.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        const props = properties(body);
        const setsPadding = props.some((p) => PADDING_PROPERTY.test(p));
        const setsOther = props.some((p) => !PADDING_PROPERTY.test(p));
        for (const selector of splitOutsideParens(selectorText, /,/).map((s) => s.trim())) {
            const compounds = buttonCompounds(selector);
            const unguarded = compounds.some((c) => !c.includes(GUARD));
            const guarded = compounds.some((c) => c.includes(GUARD));
            if (unguarded && setsPadding) out.push({ selector, reason: "unguarded" });
            else if (guarded && setsOther) out.push({ selector, reason: "guarded-extra" });
        }
    }
    return out;
}
