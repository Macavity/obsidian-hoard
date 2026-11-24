/**
 * The small type badge: a coloured pill when `colored` is on, plain text otherwise. The caller
 * resolves label and colour; the badge knows no Type.
 */
export function renderTypeBadge(text: string, color: string, colored: boolean): HTMLElement {
    const badge = createSpan({ cls: colored ? "hoard-badge hoard-badge--colored" : "hoard-badge", text });
    if (colored) badge.setCssProps({ "--hoard-badge-color": color });
    return badge;
}
