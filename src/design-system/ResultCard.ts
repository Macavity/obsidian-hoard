// ResultCard: one search hit as a button (cover, title, meta). It knows no Type; the caller resolves every text.

import { isWebAddress } from "../shared/domain/webAddress";

export interface ResultCardSpec {
    /** Loaded only when it is an http or https address. */
    thumbUrl?: string;
    title: string;
    /** The muted line under the title. */
    meta: string;
    /** Already translated; set for a hit the library holds, it dims the card and badges the cover. */
    marked?: string;
    onSelect(): void;
}

/** Appends the card to `host` and returns it. A real button, so Tab reaches it and Enter or Space picks it. */
export function renderResultCard(host: HTMLElement, spec: ResultCardSpec): HTMLElement {
    const card = host.createEl("button", { cls: "hoard-result-card", attr: { type: "button" } });
    const thumb = card.createDiv({ cls: "hoard-result-card__thumb" });
    thumb.createSpan({ cls: "hoard-result-card__placeholder", text: (spec.title.trim().charAt(0) || "?").toUpperCase() });
    if (spec.thumbUrl && isWebAddress(spec.thumbUrl)) {
        // the placeholder stays underneath; a cover that fails to load removes itself and shows it again
        const img = thumb.createEl("img", { cls: "hoard-result-card__cover hoard-cover-fill", attr: { src: spec.thumbUrl, alt: "", loading: "lazy" } });
        img.addEventListener("error", () => img.remove());
    }
    if (spec.marked) {
        card.addClass("is-marked");
    }
    const text = card.createDiv({ cls: "hoard-result-card__text" });
    // over the cover in a grid, above the title in a list (the cover is too narrow for the words there)
    if (spec.marked) text.createDiv({ cls: "hoard-result-card__badge", text: spec.marked });
    text.createDiv({ cls: "hoard-result-card__title", text: spec.title });
    text.createDiv({ cls: "hoard-result-card__meta", text: spec.meta });
    card.addEventListener("click", () => spec.onSelect());
    return card;
}
