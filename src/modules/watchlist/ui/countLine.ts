// The line over both views that counts the visible titles.

import { t } from "../../../shared/i18n";

export interface CountLine {
    el: HTMLElement;
    set(count: number): void;
}

export function renderCountLine(parent: HTMLElement): CountLine {
    const el = parent.createDiv({ cls: "hoard-watchlist__count" });
    const text = el.createSpan({ cls: "hoard-watchlist__count-text" });
    return {
        el,
        set: (count) => {
            text.textContent = t("list.count", { count });
        },
    };
}
