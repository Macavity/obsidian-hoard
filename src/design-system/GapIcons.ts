// GapIcons: the warning and info icons with counts on a list tab's count line; a click opens the gaps list.
import { createIconButton } from "./IconButton";

export interface GapCounts {
    fillable: number;
    elsewhere: number;
}

/** Already translated; the label of each icon for a given count. */
export interface GapIconsTexts {
    fillable(n: number): string;
    elsewhere(n: number): string;
}

export interface GapIcons {
    el: HTMLElement;
    set(counts: GapCounts): void;
}

interface GapButton {
    btn: HTMLButtonElement;
    num: HTMLElement;
    label(n: number): string;
}

function createGapButton(parent: HTMLElement, icon: string, cls: string, label: (n: number) => string, onOpen: () => void): GapButton {
    const btn = createIconButton(parent, { icon, label: label(0), cls: `hoard-missing-icons__btn ${cls}` });
    const num = btn.createSpan({ cls: "hoard-missing-icons__count" });
    btn.addEventListener("click", () => onOpen());
    return { btn, num, label };
}

function showGap(gap: GapButton, n: number): void {
    gap.btn.hidden = n === 0;
    gap.num.textContent = String(n);
    gap.btn.setAttribute("aria-label", gap.label(n));
}

export function renderGapIcons(parent: HTMLElement, texts: GapIconsTexts, onOpen: () => void): GapIcons {
    const el = parent.createDiv({ cls: "hoard-missing-icons" });
    el.hidden = true;
    const fillable = createGapButton(el, "alert-triangle", "hoard-missing-icons__btn--fillable", (n) => texts.fillable(n), onOpen);
    const elsewhere = createGapButton(el, "info", "hoard-missing-icons__btn--elsewhere", (n) => texts.elsewhere(n), onOpen);
    fillable.btn.hidden = true;
    elsewhere.btn.hidden = true;
    return {
        el,
        set: (counts) => {
            showGap(fillable, counts.fillable);
            showGap(elsewhere, counts.elsewhere);
            el.hidden = counts.fillable === 0 && counts.elsewhere === 0;
        },
    };
}

/** What a detail view needs to show the missing data of its one entry. */
export interface DetailGaps {
    /** The gaps of entry `id` per category. */
    counts(id: string): GapCounts;
    /** Subscribes to changes; returns the unsubscribe function. */
    onChange(cb: () => void): () => void;
    /** Opens the gaps dialog of entry `id`. */
    open(id: string): void;
    texts: GapIconsTexts;
}

/** Draws the icons of the entry `id()` names into `slot` and keeps them current; returns the unsubscribe function. Without `gaps` it draws nothing. */
export function mountDetailGaps(slot: HTMLElement, gaps: DetailGaps | undefined, id: () => string): () => void {
    if (!gaps) return () => undefined;
    const icons = renderGapIcons(slot, gaps.texts, () => gaps.open(id()));
    const show = (): void => icons.set(gaps.counts(id()));
    show();
    return gaps.onChange(show);
}
