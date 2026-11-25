// A film's one progress control: "Mark as watched" instead of an episode grid (progress R9).

import { setTooltip } from "obsidian";
import { t } from "../../../shared/i18n";

export interface MarkWatchedButton {
    /** Repaints label and state from `watched()`. */
    refresh(): void;
}

/** A toggle button; `watched` is read on every repaint, `onToggle` runs on every click. */
export function renderMarkWatchedButton(parent: HTMLElement, watched: () => boolean, onToggle: () => void): MarkWatchedButton {
    const button = parent.createEl("button", { cls: "hoard-episodes__mark-watched", attr: { type: "button" } });
    const refresh = (): void => {
        const done = watched();
        button.textContent = t(done ? "detail.markWatched.watched" : "detail.markWatched.mark");
        button.toggleClass("is-watched", done);
        button.setAttribute("aria-pressed", done ? "true" : "false");
        setTooltip(button, t(done ? "detail.markWatched.unmarkHint" : "detail.markWatched.mark"));
    };
    button.addEventListener("click", onToggle);
    refresh();
    return { refresh };
}
