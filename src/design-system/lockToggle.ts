// The lock of an entry's source data (seasons, volumes): shows whether the sources may change them and switches it.

import { setIcon, setTooltip } from "obsidian";
import { createIconButton } from "./IconButton";

export interface LockToggleOptions {
    locked: boolean;
    /** Already translated; the label of each state is the button's accessible name and tooltip. */
    labels: { locked: string; unlocked: string };
    /** Called with the state a click asks for. */
    onToggle: (locked: boolean) => void;
}

export interface LockToggleHandle {
    update(locked: boolean): void;
}

/** A closed lock (accented) while locked, an open one (muted) otherwise; a click asks for the other state. */
export function lockToggle(host: HTMLElement, opts: LockToggleOptions): LockToggleHandle {
    let locked = opts.locked;
    const btn = createIconButton(host, { icon: "lock", label: opts.labels.locked, variant: "sm", cls: "hoard-lock-toggle" });
    const update = (next: boolean): void => {
        locked = next;
        const label = next ? opts.labels.locked : opts.labels.unlocked;
        btn.toggleClass("is-locked", next);
        btn.setAttribute("aria-pressed", String(next));
        btn.setAttribute("aria-label", label);
        setTooltip(btn, label);
        setIcon(btn, next ? "lock" : "lock-open");
    };
    btn.addEventListener("click", () => opts.onToggle(!locked));
    update(locked);
    return { update };
}
