import { setIcon, setTooltip } from "obsidian";

export interface ListToolbarOptions {
    /** Two stacked panes behind a toggle instead of one row. */
    phone: boolean;
    /** Phone only, the initial state: true shows the actions, false the search. */
    expanded: boolean;
    onToggleExpanded(expanded: boolean): void;
    /** Already translated; the toggle's name while the search shows (`showActions`) and while the actions show (`showSearch`). */
    toggleLabels: { showActions: string; showSearch: string };
}

export interface ListToolbarSlots {
    search: HTMLElement;
    actions: HTMLElement;
    /** Stays visible in both phone states, e.g. the add button. */
    trailing: HTMLElement;
}

function createToggle(parent: HTMLElement, opts: ListToolbarOptions, panes: { search: HTMLElement; actions: HTMLElement }): void {
    let expanded = opts.expanded;
    const btn = parent.createEl("button", { cls: "hoard-toolbar__toggle", attr: { type: "button" } });
    const apply = (): void => {
        panes.search.toggleClass("is-hidden", expanded);
        panes.actions.toggleClass("is-hidden", !expanded);
        // the faded-out pane stays in the DOM; inert keeps Tab and typing out of it
        for (const [pane, off] of [[panes.search, expanded], [panes.actions, !expanded]] as const) {
            if (off) pane.setAttribute("inert", "");
            else pane.removeAttribute("inert");
        }
        const label = expanded ? opts.toggleLabels.showSearch : opts.toggleLabels.showActions;
        setIcon(btn, expanded ? "search" : "sliders-horizontal");
        setTooltip(btn, label);
        btn.setAttribute("aria-label", label);
        btn.setAttribute("aria-expanded", String(expanded));
    };
    apply();
    btn.addEventListener("click", () => {
        expanded = !expanded;
        opts.onToggleExpanded(expanded);
        apply();
    });
}

/**
 * The header row of a list tab. Desktop: search, actions and trailing in one row. Phone: search and actions
 * share a fixed-height slot as two panes that crossfade (only opacity animates, so nothing reflows), a square
 * toggle at the right swaps them, and `trailing` stays put. The caller fills the returned slots.
 */
export function renderListToolbar(parent: HTMLElement, opts: ListToolbarOptions): ListToolbarSlots {
    const row = parent.createDiv({ cls: "hoard-toolbar hoard-flex-row" });
    if (!opts.phone) {
        return {
            search: row.createDiv({ cls: "hoard-toolbar__search" }),
            actions: row.createDiv({ cls: "hoard-toolbar__actions hoard-flex-row" }),
            trailing: row.createDiv({ cls: "hoard-toolbar__trailing hoard-controls" }),
        };
    }
    row.addClass("hoard-toolbar--phone");
    const slot = row.createDiv({ cls: "hoard-toolbar__slot" });
    const search = slot.createDiv({ cls: "hoard-toolbar__pane hoard-toolbar__search" });
    const actions = slot.createDiv({ cls: "hoard-toolbar__pane hoard-toolbar__actions hoard-flex-row" });
    const trailing = row.createDiv({ cls: "hoard-toolbar__trailing hoard-controls" });
    createToggle(row, opts, { search, actions });
    return { search, actions, trailing };
}
