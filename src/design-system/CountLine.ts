// CountLine: the line over a list tab's views that counts the visible titles; `text` words the count.

export interface CountLine {
    el: HTMLElement;
    set(count: number): void;
    /** Right-aligned slot for extra controls. */
    slot: HTMLElement;
}

export function renderCountLine(parent: HTMLElement, text: (count: number) => string): CountLine {
    const el = parent.createDiv({ cls: "hoard-list__count" });
    const span = el.createSpan({ cls: "hoard-list__count-text" });
    const slot = el.createDiv({ cls: "hoard-list__count-slot" });
    return {
        el,
        slot,
        set: (count) => {
            span.textContent = text(count);
        },
    };
}
