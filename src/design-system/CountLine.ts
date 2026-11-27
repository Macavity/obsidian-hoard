// CountLine: the line over a list tab's views that counts the visible titles; `text` words the count.

export interface CountLine {
    el: HTMLElement;
    set(count: number): void;
}

export function renderCountLine(parent: HTMLElement, text: (count: number) => string): CountLine {
    const el = parent.createDiv({ cls: "hoard-list__count" });
    const span = el.createSpan({ cls: "hoard-list__count-text" });
    return {
        el,
        set: (count) => {
            span.textContent = text(count);
        },
    };
}
