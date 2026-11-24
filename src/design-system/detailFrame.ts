import { Platform } from "obsidian";

/** `base`, plus `phone` on a phone: for a row whose phone layout is keyed on the row itself. A tablet gets the desktop layout. */
export function phoneRowClass(base: string, phone: string): string {
    return Platform.isPhone ? `${base} ${phone}` : base;
}

/** Marks the content root of a detail modal (src/styles/detail-frame.css). */
export function markDetailRoot(contentEl: HTMLElement): void {
    contentEl.addClass("hoard-detail");
}
