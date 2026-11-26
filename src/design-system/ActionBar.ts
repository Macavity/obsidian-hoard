import { createIconButton } from "./IconButton";

export interface ActionBarOptions {
    /** Already translated; the accessible name and tooltip of the red ✕. */
    deleteLabel: string;
    onDelete(): void;
    /** Already translated; the select's first, empty option. */
    statusPlaceholder: string;
    statuses: readonly { value: string; label: string }[];
    onStatus(value: string): void;
}

/** The selection action bar: a red ✕ that deletes and a select that sets a status on the selection. */
export function renderActionBar(parent: HTMLElement, opts: ActionBarOptions): HTMLElement {
    const bar = parent.createDiv({ cls: "hoard-action-bar" });
    const del = createIconButton(bar, { icon: "x", label: opts.deleteLabel, cls: "hoard-action-bar__delete" });
    del.addEventListener("click", () => opts.onDelete());

    const select = bar.createEl("select", { cls: "dropdown hoard-action-bar__status", attr: { "aria-label": opts.statusPlaceholder } });
    select.createEl("option", { text: opts.statusPlaceholder, value: "" });
    for (const status of opts.statuses) select.createEl("option", { text: status.label, value: status.value });
    select.addEventListener("change", () => {
        const value = select.value;
        if (!value) return;
        opts.onStatus(value);
        select.value = "";
    });
    return bar;
}
