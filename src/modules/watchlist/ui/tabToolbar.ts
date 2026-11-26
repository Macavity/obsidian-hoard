// The tab's toolbar: search, then saved filter, filters, sorting, the selection and the view switch, then "+". On the phone
// search and actions are two panes behind a toggle; the pane shown is kept for the session.

import { setIcon } from "obsidian";
import { renderActionBar } from "../../../design-system/ActionBar";
import { createIconButton } from "../../../design-system/IconButton";
import { renderListToolbar } from "../../../design-system/ListToolbar";
import { type SearchBoxHandle, renderSearchBox } from "../../../design-system/SearchBox";
import { t } from "../../../shared/i18n";
import { labelFor } from "../../../shared/i18n/labels";
import { hasActiveFilter, sameFilters } from "../../../shared/listing/listFilter";
import type { ListState } from "../../../shared/listing/listState";
import { isWatchStatus, PICKABLE_STATUSES, type WatchStatus } from "../domain/model";
import { VIEW_ICON } from "./tabPopovers";

export interface ToolbarHost {
    phone: boolean;
    state(): ListState;
    onQuery(query: string): void;
    onHelp(): void;
    onAdd(): void;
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
    onStatusSelected(status: WatchStatus): void;
}

const textButton = (parent: HTMLElement, cls: string, text: string): HTMLButtonElement =>
    parent.createEl("button", { cls, text, attr: { type: "button" } });

/** On the phone "+" is an icon with an accessible name; elsewhere it carries its label. */
function renderAdd(parent: HTMLElement, host: ToolbarHost): void {
    const label = t("list.add");
    let btn: HTMLButtonElement;
    if (host.phone) {
        btn = createIconButton(parent, { icon: "plus", label, cls: "hoard-watchlist__add hoard-watchlist__add--icon", variant: "framed" });
    } else {
        btn = parent.createEl("button", { cls: "hoard-watchlist__add mod-cta", attr: { type: "button" } });
        setIcon(btn.createSpan({ cls: "hoard-watchlist__add-icon" }), "plus");
        btn.createSpan({ text: label });
    }
    btn.addEventListener("click", () => host.onAdd());
}

/** "Saved filter" only with a preset, highlighted while the live filters equal it. */
function renderSavedFilter(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    const preset = state.preset;
    if (!preset) return;
    const btn = textButton(parent, "hoard-watchlist__saved-filter", t("list.filter.savedFilter"));
    btn.toggleClass("is-active", sameFilters(state.filters, preset));
    btn.addEventListener("click", () => host.onApplyPreset());
}

/** "Filters ▼" with a dot, and "✕ clear" beside it, both only while a filter is active. */
function renderFilters(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    const active = hasActiveFilter(state.filters);
    const btn = textButton(parent, "hoard-watchlist__filters", t("list.filter.button"));
    btn.addEventListener("click", () => host.openFilters(btn));
    if (!active) return;
    btn.createSpan({ cls: "hoard-watchlist__filter-dot", attr: { role: "img", "aria-label": t("list.filter.active") } });
    const clear = textButton(parent, "hoard-watchlist__clear-filters", t("list.filter.clear"));
    clear.setAttribute("aria-label", t("list.filter.clearTip"));
    clear.addEventListener("click", () => host.onClearFilters());
}

/** While something is selected: the action bar with delete and the status for every pickable status. */
function renderBulkBar(parent: HTMLElement, host: ToolbarHost): void {
    renderActionBar(parent, {
        deleteLabel: t("list.select.delete"),
        onDelete: () => host.onDeleteSelected(),
        statusPlaceholder: t("list.select.status"),
        statuses: PICKABLE_STATUSES.map((s) => ({ value: s, label: labelFor("status", s) })),
        onStatus: (value) => {
            if (isWatchStatus(value)) host.onStatusSelected(value);
        },
    });
}

/** "Select", and while selecting "All" / "None" before a red "Cancel"; the action bar comes first once something is selected. */
function renderSelection(parent: HTMLElement, host: ToolbarHost, state: ListState): void {
    if (state.selecting && state.selected.size > 0) renderBulkBar(parent, host);
    if (state.selecting) {
        const all = textButton(parent, "hoard-watchlist__select-all", t(state.selected.size > 0 ? "list.select.none" : "list.select.all"));
        all.addEventListener("click", () => host.onSelectAll());
    }
    const select = textButton(parent, "hoard-watchlist__select", t(state.selecting ? "list.select.cancel" : "list.select.button"));
    select.toggleClass("mod-warning", state.selecting);
    select.addEventListener("click", () => host.onToggleSelecting());
}

function renderActions(parent: HTMLElement, host: ToolbarHost): void {
    const state = host.state();
    renderSavedFilter(parent, host, state);
    renderFilters(parent, host, state);
    const sort = textButton(parent, "hoard-watchlist__sort", t("list.sort.button"));
    sort.addEventListener("click", () => host.openSort(sort));
    renderSelection(parent, host, state);
    const view = createIconButton(parent, { icon: VIEW_ICON[state.view], label: t("list.view.button"), cls: "hoard-watchlist__view" });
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
            toggleLabels: { showActions: t("list.toolbar.showActions"), showSearch: t("list.toolbar.showSearch") },
        });
        this.search = renderSearchBox(slots.search, {
            value: host.state().query,
            placeholder: t("list.search.placeholder"),
            clearLabel: t("list.search.clear"),
            helpLabel: t("list.search.help"),
            onInput: (query) => host.onQuery(query),
            onHelp: () => host.onHelp(),
        });
        this.actions = slots.actions;
        renderAdd(slots.trailing, host);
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
