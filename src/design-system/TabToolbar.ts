// TabToolbar: a list tab's toolbar: search, then saved filter, filters, sorting, the selection and the view switch,
// then "+". On the phone search and actions are two panes behind a toggle; the pane shown is kept for the session.

import { setIcon } from "obsidian";
import { hasActiveFilter, sameFilters } from "../shared/listing/listFilter";
import type { ListState } from "../shared/listing/listState";
import { renderActionBar } from "./ActionBar";
import { createIconButton } from "./IconButton";
import { VIEW_ICON } from "./ListPopovers";
import type { ListTabTexts } from "./listTexts";
import { renderListToolbar } from "./ListToolbar";
import { type SearchBoxHandle, renderSearchBox } from "./SearchBox";

export interface ToolbarHost {
    phone: boolean;
    texts: ListTabTexts;
    /** The statuses the action bar sets, in order. */
    statuses: readonly { value: string; label: string }[];
    state(): ListState;
    onQuery(query: string): void;
    onHelp(): void;
    /** Undefined: no "+". */
    onAdd: (() => void) | undefined;
    onToggleExpanded(expanded: boolean): void;
    onApplyPreset(): void;
    onClearFilters(): void;
    openFilters(anchor: HTMLElement): void;
    openSort(anchor: HTMLElement): void;
    openView(anchor: HTMLElement): void;
    /** Select / Cancel: enters or leaves the selection mode. */
    onToggleSelecting(): void;
    /** All / None. */
    onSelectAll(): void;
    onDeleteSelected(): void;
    onStatusSelected(status: string): void;
}

const textButton = (parent: HTMLElement, cls: string, text: string): HTMLButtonElement =>
    parent.createEl("button", { cls, text, attr: { type: "button" } });

/** On the phone "+" is an icon with an accessible name; elsewhere it carries its label. */
function renderAdd(parent: HTMLElement, host: ToolbarHost, onAdd: () => void): void {
    const label = host.texts.add;
    let btn: HTMLButtonElement;
    if (host.phone) {
        btn = createIconButton(parent, { icon: "plus", label, cls: "hoard-list__add hoard-list__add--icon", variant: "framed" });
    } else {
        btn = parent.createEl("button", { cls: "hoard-list__add mod-cta", attr: { type: "button" } });
        setIcon(btn.createSpan({ cls: "hoard-list__add-icon" }), "plus");
        btn.createSpan({ text: label });
    }
    btn.addEventListener("click", () => onAdd());
}

/** "Saved filter" only with a preset, highlighted while the live filters equal it. */
function renderSavedFilter(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    const preset = state.preset;
    if (!preset) return;
    const btn = textButton(parent, "hoard-list__saved-filter", host.texts.savedFilter);
    btn.toggleClass("is-active", sameFilters(state.filters, preset));
    btn.addEventListener("click", () => host.onApplyPreset());
}

/** "Filters ▼" with a dot, and "✕ clear" beside it, both only while a filter is active. */
function renderFilters(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    const active = hasActiveFilter(state.filters);
    const { texts } = host;
    const btn = textButton(parent, "hoard-list__filters", texts.filters);
    btn.addEventListener("click", () => host.openFilters(btn));
    if (!active) return;
    btn.createSpan({ cls: "hoard-list__filter-dot", attr: { role: "img", "aria-label": texts.filtersActive } });
    const clear = textButton(parent, "hoard-list__clear-filters", texts.clearFilters);
    clear.setAttribute("aria-label", texts.clearFiltersTip);
    clear.addEventListener("click", () => host.onClearFilters());
}

/** While something is selected: the action bar with delete and the status for every pickable status. */
function renderBulkBar(parent: HTMLElement, host: ToolbarHost): void {
    renderActionBar(parent, {
        deleteLabel: host.texts.deleteSelected,
        onDelete: () => host.onDeleteSelected(),
        statusPlaceholder: host.texts.statusPlaceholder,
        statuses: host.statuses,
        onStatus: (value) => {
            if (host.statuses.some((s) => s.value === value)) host.onStatusSelected(value);
        },
    });
}

/** "Select", and while selecting "All" / "None" before a red "Cancel"; the action bar comes first once something is selected. */
function renderSelection(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    const { texts } = host;
    if (state.selecting && state.selected.size > 0) renderBulkBar(parent, host);
    if (state.selecting) {
        const all = textButton(parent, "hoard-list__select-all", state.selected.size > 0 ? texts.selectNone : texts.selectAll);
        all.addEventListener("click", () => host.onSelectAll());
    }
    const select = textButton(parent, "hoard-list__select", state.selecting ? texts.cancel : texts.select);
    select.toggleClass("mod-warning", state.selecting);
    select.addEventListener("click", () => host.onToggleSelecting());
}

function renderActions(parent: HTMLElement, host: ToolbarHost): void {
    const state = host.state();
    renderSavedFilter(parent, host, state);
    renderFilters(parent, host, state);
    const sort = textButton(parent, "hoard-list__sort", host.texts.sort);
    sort.addEventListener("click", () => host.openSort(sort));
    renderSelection(parent, host, state);
    const view = createIconButton(parent, { icon: VIEW_ICON[state.view], label: host.texts.view, cls: "hoard-list__view" });
    view.addEventListener("click", () => host.openView(view));
}

export class TabToolbar {
    private readonly actions: HTMLElement;
    private readonly search: SearchBoxHandle;

    constructor(parent: HTMLElement, private readonly host: ToolbarHost) {
        const slots = renderListToolbar(parent, {
            phone: host.phone,
            expanded: host.state().toolbarExpanded,
            onToggleExpanded: (expanded) => host.onToggleExpanded(expanded),
            toggleLabels: { showActions: host.texts.showActions, showSearch: host.texts.showSearch },
        });
        this.search = renderSearchBox(slots.search, {
            value: host.state().query,
            placeholder: host.texts.searchPlaceholder,
            clearLabel: host.texts.searchClear,
            helpLabel: host.texts.searchHelp,
            onInput: (query) => host.onQuery(query),
            onHelp: () => host.onHelp(),
        });
        this.actions = slots.actions;
        if (host.onAdd) renderAdd(slots.trailing, host, host.onAdd);
        this.update();
    }

    /** Redraws the actions from the state; the search box and the phone pane stay. */
    update(): void {
        this.actions.empty();
        renderActions(this.actions, this.host);
    }

    /** Shows `query` in the search box without reporting it. */
    setQuery(query: string): void {
        this.search.set(query);
    }

    destroy(): void {
        this.search.destroy();
    }
}
