// Shelf: the DOM pieces of a shelf in the card view — a header `Label (N)` with an optional tri-state
// select box, a single non-wrapping strip of cards, and a muted empty hint. Which items a shelf holds
// and in which order is the caller's business; every text arrives as a parameter.

export type SelectState = "none" | "some" | "all";

export interface ShelfHeaderOptions {
    label: string;
    count: number;
    /** Tri-state box before the label (selection mode); `label` is its accessible name. */
    select?: { state: SelectState; label: string; onToggle(): void };
}

const SELECT_LOOK: Record<SelectState, { text: string; pressed: string; cls: string }> = {
    none: { text: "", pressed: "false", cls: "" },
    some: { text: "–", pressed: "mixed", cls: "is-partial" },
    all: { text: "✓", pressed: "true", cls: "is-all" },
};

export function renderShelfHeader(parent: HTMLElement, opts: ShelfHeaderOptions): HTMLElement {
    const header = parent.createDiv({ cls: "hoard-shelf__header" });
    if (opts.select) renderSelectBox(header, opts.select);
    header.createSpan({ cls: "hoard-shelf__label", text: opts.label });
    header.createSpan({ cls: "hoard-shelf__count", text: ` (${opts.count})` });
    return header;
}

function renderSelectBox(header: HTMLElement, select: NonNullable<ShelfHeaderOptions["select"]>): void {
    const look = SELECT_LOOK[select.state];
    const box = header.createEl("button", {
        cls: "hoard-shelf__select",
        text: look.text,
        attr: { type: "button", "aria-label": select.label, "aria-pressed": look.pressed },
    });
    if (look.cls) box.addClass(look.cls);
    box.addEventListener("click", (e) => {
        e.stopPropagation();
        select.onToggle();
    });
}

/** One horizontally scrolling strip of `cards`, each `cardWidth` px wide. */
export function renderShelfStrip(parent: HTMLElement, cards: readonly HTMLElement[], cardWidth: number): HTMLElement {
    const strip = parent.createDiv({ cls: "hoard-shelf__strip" });
    strip.setCssProps({ "--hoard-shelf-card-width": `${cardWidth}px` });
    for (const card of cards) strip.appendChild(card);
    return strip;
}

export function renderShelfEmpty(parent: HTMLElement, text: string): HTMLElement {
    return parent.createDiv({ cls: "hoard-shelf__empty", text });
}
