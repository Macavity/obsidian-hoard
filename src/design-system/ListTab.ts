// ListTab: the frame of an owner's list tab. It holds the list state, works out what is visible on every change and
// hands it to the card or the list view. The device keeps view, filters, sort, rows and preset; the search lives for
// the session. Everything about the owner's entries comes in through the spec: models, menus, filters, texts.

import { toIsoDate } from "../shared/domain/date";
import type { EntryBase } from "../shared/domain/entry";
import type { CommonFilterable } from "../shared/listing/filterCriteria";
import { hasActiveFilter, type ListFilters, NO_FILTERS, visibleEntries } from "../shared/listing/listFilter";
import type { Compare, SortChoice } from "../shared/listing/listOrder";
import type { ListState, StoredListState } from "../shared/listing/listState";
import { moveShelf, toggleShelf, type ShelfLayoutEntry } from "../shared/listing/shelfLayout";
import { buildShelves, type ShelfSpec } from "../shared/listing/shelves";
import { CardsView, type CardsSpec } from "./CardsView";
import { type GapCounts, type GapIcons, type GapIconsTexts, renderGapIcons } from "./GapIcons";
import type { FilterSectionSpec } from "./FilterPanel";
import { deleteSelected, type ListBulk, setStatusSelected } from "./listBulk";
import { openListFilters, openViewMenu } from "./ListPopovers";
import type { ListTabTexts } from "./listTexts";
import { ListView, type RowsSpec } from "./ListView";
import { hiddenSelected, pruneSelection, type SelectionHooks, toggleMany, toggleOne } from "./selection";
import type { ShelfCustomizeOptions } from "./ShelfCustomizeModal";
import { openSortPopover, type SortKeySpec } from "./SortPopover";
import { TabToolbar, type ToolbarHost } from "./TabToolbar";

/** An entry a list tab shows: the base contract; an owner without types or priorities leaves them out. */
export type ListEntry = EntryBase & Partial<Pick<CommonFilterable, "type" | "priority">>;

/** Subscribes to a change; returns the unsubscribe. */
export type Subscribe = (cb: () => void) => () => void;

/** Where a card, a row and the toolbar lead; the wiring binds them to the app. */
export interface ListOpeners {
    detail(id: string): void;
    /** Undefined: the tab has no "+". */
    add?(): void;
    searchHelp(): void;
    shelfCustomize(opts: ShelfCustomizeOptions): void;
}

/** The owner's missing source data as the tab shows it: the counts under the count line and the list a click opens. */
export interface ListGaps {
    counts(): GapCounts;
    onChange: Subscribe;
    open(): void;
    texts: GapIconsTexts;
}

/** Everything a list tab knows of its owner. */
export interface ListTabSpec<E extends ListEntry, R extends { id: string }> {
    entries: { list(): readonly E[]; onChange: Subscribe };
    state: { load(): StoredListState; save(part: Partial<StoredListState>): Promise<void> };
    shelves: ShelfSpec<E>;
    /** The ids matching `query`; null while it is empty. */
    search(entries: readonly E[], query: string): ReadonlySet<string> | null;
    /** The list order, ties included. */
    comparator(sort: SortChoice, today: string): Compare<E>;
    cards: Omit<CardsSpec<E>, "onOpen" | "texts">;
    rows: RowsSpec<E, R>;
    filters(entries: readonly E[]): FilterSectionSpec[];
    sortKeys: readonly SortKeySpec[];
    /** The statuses the action bar sets. */
    statuses: readonly { value: string; label: string }[];
    bulk: ListBulk;
    open: ListOpeners;
    texts: ListTabTexts;
    /** Changes that redraw the tab, e.g. the settings. */
    redrawOn: readonly Subscribe[];
    /** Changes that matter only to a search, e.g. names from a cache; they redraw while a search is active. */
    searchOn: readonly Subscribe[];
    /** Missing source data; undefined: no icons on the count line. */
    gaps?: ListGaps;
}

const NO_GAPS: GapCounts = { fillable: 0, elsewhere: 0 };

export class ListTab<E extends ListEntry, R extends { id: string }> {
    private readonly state: ListState;
    private readonly toolbar: TabToolbar;
    /** The warning about selected titles the search or filter hides; empty (and not shown) while there are none. */
    private readonly hiddenLine: HTMLElement;
    private readonly body: HTMLElement;
    private readonly unsubscribe: Array<() => void>;
    /** The gap icons of the shown view's count line. */
    private gapIcons: GapIcons | null = null;
    private cards: CardsView<E> | null = null;
    private list: ListView<E, R> | null = null;
    /** The titles shown by the last render, for "All". */
    private visibleIds: string[] = [];
    /** The filter panel or sort popover opened last; it hangs on the body, so destroy closes it. */
    private popover: { close(): void } | null = null;
    /** Late callbacks (search debounce, the end of a bulk run) find the tab gone and do nothing. */
    private destroyed = false;

    constructor(
        private readonly host: HTMLElement,
        private readonly spec: ListTabSpec<E, R>,
        private readonly isPhone: () => boolean,
    ) {
        this.state = { ...spec.state.load(), query: "", selecting: false, selected: new Set(), toolbarExpanded: false };
        host.addClass("hoard-list");
        this.toolbar = new TabToolbar(host.createDiv({ cls: "hoard-list__header" }), this.toolbarHost());
        this.hiddenLine = host.createDiv({ cls: "hoard-list__hidden-selected", attr: { role: "status" } });
        this.body = host.createDiv({ cls: "hoard-list__body hoard-fill-column" });
        this.unsubscribe = [
            spec.entries.onChange(() => {
                this.pruneSelection();
                this.render();
            }),
            ...spec.redrawOn.map((on) => on(() => this.render())),
            ...spec.searchOn.map((on) =>
                on(() => {
                    if (this.state.query.trim()) this.render();
                }),
            ),
            ...(spec.gaps ? [spec.gaps.onChange(() => this.gapIcons?.set(spec.gaps?.counts() ?? NO_GAPS))] : []),
        ];
        this.render();
    }

    /** Sets the search, shows it in the search box and redraws. */
    searchFor(query: string): void {
        this.state.query = query;
        this.toolbar.setQuery(query);
        this.render();
    }

    destroy(): void {
        this.destroyed = true;
        this.closePopover();
        this.toolbar.destroy();
        for (const off of this.unsubscribe.splice(0)) off();
        this.dropView();
        this.host.empty();
        this.host.removeClass("hoard-list");
    }

    /** Applies and keeps a change of the stored state, then redraws toolbar and view. */
    private change(part: Partial<StoredListState>): void {
        if (this.destroyed) return;
        Object.assign(this.state, part);
        this.spec.state.save(part).catch((error: unknown) => console.error("[Hoard] could not save the list state", error));
        this.toolbar.update();
        this.render();
    }

    private selection(): SelectionHooks {
        const { selecting, selected } = this.state;
        return {
            selecting,
            selected,
            onToggle: (id) => this.select(toggleOne(this.state.selected, id)),
            onToggleMany: (ids, on) => this.select(toggleMany(this.state.selected, ids, on)),
        };
    }

    /** Takes a new selection; the toolbar shows "None" and the action bar from it. */
    private select(selected: ReadonlySet<string>): void {
        if (this.destroyed) return;
        this.state.selected = selected;
        this.toolbar.update();
        this.render();
    }

    /** Select / Cancel: either way the selection starts empty. */
    private toggleSelecting(): void {
        this.state.selecting = !this.state.selecting;
        this.select(new Set());
    }

    /** A deleted or renamed title leaves the selection. */
    private pruneSelection(): void {
        const { selected } = this.state;
        if (selected.size === 0) return;
        const pruned = pruneSelection(selected, new Set(this.spec.entries.list().map((e) => e.id)));
        if (pruned.size === selected.size) return;
        this.state.selected = pruned;
        this.toolbar.update();
    }

    /** Delete empties the selection and keeps the mode. */
    private deleteSelection(): void {
        const ids = [...this.state.selected];
        deleteSelected(ids, hiddenSelected(this.state.selected, this.visibleIds), this.spec.bulk, this.spec.texts)
            .then((deleted) => {
                if (deleted) this.select(new Set());
            })
            .catch((error: unknown) => console.error("[Hoard] could not change the selected titles", error));
    }

    /** Status keeps the selection. */
    private setSelectionStatus(value: string): void {
        const status = this.spec.statuses.find((s) => s.value === value);
        if (!status) return;
        setStatusSelected([...this.state.selected], status, this.spec.bulk, this.spec.texts).catch((error: unknown) =>
            console.error("[Hoard] could not change the selected titles", error),
        );
    }

    private render(): void {
        if (this.destroyed) return;
        const { spec } = this;
        const today = toIsoDate(new Date());
        const all = spec.entries.list();
        const { filters, query, sort, layout } = this.state;
        const matched = spec.search(all, query);
        const visible = visibleEntries(all, filters, matched, today);
        this.visibleIds = visible.map((e) => e.id);
        this.showHidden();
        const compare = spec.comparator(sort, today);
        const selection = this.selection();
        if (this.state.view === "list") {
            this.listView().show({ rows: visible.sort(compare).map((e) => spec.rows.model(e, today)), selection });
            return;
        }
        const narrowed = matched !== null || hasActiveFilter(filters);
        const sections = buildShelves(spec.shelves, all, new Set(this.visibleIds), layout, compare, today, narrowed);
        this.cardsView().show({ sections, count: visible.length, today, selection });
    }

    /** Says how many selected titles the search or filter hides, as the selection, search or filter change. */
    private showHidden(): void {
        const hidden = this.state.selecting ? hiddenSelected(this.state.selected, this.visibleIds) : 0;
        this.hiddenLine.setText(hidden > 0 ? this.spec.texts.hiddenSelected(hidden) : "");
    }

    private cardsView(): CardsView<E> {
        if (this.cards) return this.cards;
        this.dropView();
        const { cards, texts, open } = this.spec;
        this.cards = new CardsView<E>(this.body, this.isPhone, { ...cards, texts, onOpen: (id) => open.detail(id) }, () => this.openShelfCustomize());
        this.mountGaps(this.cards.countSlot);
        return this.cards;
    }

    private listView(): ListView<E, R> {
        if (this.list) return this.list;
        this.dropView();
        this.list = new ListView<E, R>(this.body, this.isPhone, this.spec.rows, this.spec.texts, (id) => this.spec.open.detail(id));
        this.mountGaps(this.list.countSlot);
        return this.list;
    }

    /** Puts the gap icons first in the count line's slot, before any other control. */
    private mountGaps(slot: HTMLElement): void {
        const { gaps } = this.spec;
        if (!gaps) return;
        const icons = renderGapIcons(slot, gaps.texts, () => gaps.open());
        slot.prepend(icons.el);
        icons.set(gaps.counts());
        this.gapIcons = icons;
    }

    private dropView(): void {
        this.cards?.destroy();
        this.list?.destroy();
        this.cards = null;
        this.list = null;
        this.gapIcons = null;
    }

    /** Every change in the dialog applies and is kept at once; the view redraws behind it. */
    private openShelfCustomize(): void {
        const { texts, shelves } = this.spec;
        const setLayout = (layout: ShelfLayoutEntry[]): void => this.change({ layout });
        this.spec.open.shelfCustomize({
            title: texts.rowsCustomize,
            hint: texts.rowsHint,
            moveUp: texts.moveUp,
            moveDown: texts.moveDown,
            rows: () => this.state.layout.map((e) => ({ id: e.id, label: texts.shelf(e.id), enabled: e.enabled })),
            onToggle: (id, on) => setLayout(toggleShelf(this.state.layout, id, on, shelves.registry)),
            onMove: (id, by) => setLayout(moveShelf(this.state.layout, id, by)),
        });
    }

    /** Closes the filter panel or sort popover still open; opened by keyboard, no outside mousedown closed it. */
    private closePopover(): void {
        this.popover?.close();
        this.popover = null;
    }

    private openFilters(anchor: HTMLElement): void {
        this.closePopover();
        this.popover = openListFilters(anchor, {
            sections: this.spec.filters(this.spec.entries.list()),
            texts: this.spec.texts.filterPanel,
            filters: this.state.filters,
            hasPreset: this.state.preset !== null,
            onApply: (filters) => this.change({ filters }),
            onSavePreset: (preset) => this.change({ preset }),
            onDeletePreset: () => this.change({ preset: null }),
        });
    }

    private toolbarHost(): ToolbarHost {
        const copy = (f: ListFilters): ListFilters => structuredClone(f);
        const { spec } = this;
        const { texts } = spec;
        const add = spec.open.add?.bind(spec.open);
        return {
            phone: this.isPhone(),
            texts,
            statuses: spec.statuses,
            state: () => this.state,
            onQuery: (query) => {
                this.state.query = query;
                this.render();
            },
            onHelp: () => spec.open.searchHelp(),
            onAdd: add && (() => add()),
            onToggleExpanded: (expanded) => {
                this.state.toolbarExpanded = expanded;
            },
            onApplyPreset: () => {
                if (this.state.preset) this.change({ filters: copy(this.state.preset) });
            },
            onClearFilters: () => this.change({ filters: copy(NO_FILTERS) }),
            openFilters: (anchor) => this.openFilters(anchor),
            openSort: (anchor) => {
                this.closePopover();
                this.popover = openSortPopover(anchor, { keys: spec.sortKeys, texts: texts.sortPopover, choice: this.state.sort, onChange: (sort) => this.change({ sort }) });
            },
            openView: (anchor) => {
                this.closePopover();
                openViewMenu(anchor, { cards: texts.viewCards, list: texts.viewList }, this.state.view, (view) => this.change({ view }));
            },
            onToggleSelecting: () => this.toggleSelecting(),
            onSelectAll: () => this.select(new Set(this.state.selected.size > 0 ? [] : this.visibleIds)),
            onDeleteSelected: () => this.deleteSelection(),
            onStatusSelected: (status) => this.setSelectionStatus(status),
        };
    }
}
