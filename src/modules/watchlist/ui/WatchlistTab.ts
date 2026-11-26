// The watchlist tab: holds the list state, works out what is visible on every change and hands it to the card or
// the list view. The device keeps view, filters, sort, rows and preset; the search lives for the session.

import type { SearchHelpTexts } from "../../../design-system/SearchHelpModal";
import { toIsoDate } from "../../../shared/domain/date";
import { t } from "../../../shared/i18n";
import { type SortChoice, withTitleTie } from "../../../shared/listing/listOrder";
import { moveShelf, toggleShelf, type ShelfLayoutEntry } from "../../../shared/listing/shelfLayout";
import type { SettingsRead } from "../../settings/exports";
import { hasActiveFilter, type ListFilters, NO_FILTERS, visibleEntries } from "../../../shared/listing/listFilter";
import type { EntryCredits } from "../domain/listSearch";
import { entryComparator } from "../domain/listSort";
import type { ListState, StoredListState } from "../../../shared/listing/listState";
import type { WatchEntry, WatchStatus } from "../domain/model";
import { buildShelves } from "../../../shared/listing/shelves";
import { SHELF_REGISTRY, WATCH_SHELVES } from "../domain/shelves";
import type { ListStateStore } from "../../../shared/listing/ListStateStore";
import type { WatchlistRead } from "../services/WatchlistReader";
import { deleteSelected, setStatusSelected } from "./bulkRun";
import { CardsView } from "./cardsView";
import { ListView } from "./listView";
import { toRowModel } from "./rowModel";
import { hiddenSelected, pruneSelection, toggleMany, toggleOne } from "./selection";
import { shelfLabel } from "./shelfSection";
import { openViewMenu, openWatchlistFilters, openWatchlistSort } from "./tabPopovers";
import { matchedIds, searchHelpFields } from "./tabSearch";
import { TabToolbar, type ToolbarHost } from "./tabToolbar";
import type { CardSources, SelectionHooks, TabBulk, TabSettings, WatchlistOpeners } from "./tabTypes";

/** The names an entry shows, and when they change (the source cache filled in). */
export interface TabCredits {
    of(e: WatchEntry): EntryCredits;
    onChange(cb: () => void): () => void;
}

const EXAMPLES = ["exampleBoth", "examplePhrase", "exampleOneField", "exampleEither", "exampleMinus", "exampleRange", "exampleMix"] as const;

function searchHelpTexts(): SearchHelpTexts {
    return {
        title: t("list.searchHelp.title"),
        intro: t("list.searchHelp.intro"),
        examples: EXAMPLES.map((key) => t(`list.searchHelp.${key}`)),
        searches: t("list.searchHelp.searches"),
        numberRanges: t("list.searchHelp.numberRanges"),
        note: t("list.searchHelp.note"),
    };
}

export class WatchlistTab {
    private readonly state: ListState;
    private readonly toolbar: TabToolbar;
    /** The warning about selected titles the search or filter hides; empty (and not shown) while there are none. */
    private readonly hiddenLine: HTMLElement;
    private readonly body: HTMLElement;
    private readonly unsubscribe: Array<() => void>;
    private cards: CardsView | null = null;
    private list: ListView | null = null;
    /** The titles shown by the last render, for "All". */
    private visibleIds: string[] = [];
    /** The filter panel or sort popover opened last; it hangs on the body, so destroy closes it. */
    private popover: { close(): void } | null = null;
    /** Late callbacks (search debounce, the end of a bulk run) find the tab gone and do nothing. */
    private destroyed = false;

    constructor(
        private readonly host: HTMLElement,
        private readonly entries: WatchlistRead,
        private readonly settings: SettingsRead<TabSettings>,
        private readonly openers: WatchlistOpeners,
        private readonly isPhone: () => boolean,
        private readonly sources: CardSources,
        private readonly store: ListStateStore,
        private readonly credits: TabCredits,
        private readonly bulk: TabBulk,
    ) {
        this.state = { ...store.load(), query: "", selecting: false, selected: new Set(), toolbarExpanded: false };
        host.addClass("hoard-watchlist");
        this.toolbar = new TabToolbar(host.createDiv({ cls: "hoard-watchlist__header" }), this.toolbarHost());
        this.hiddenLine = host.createDiv({ cls: "hoard-watchlist__hidden-selected", attr: { role: "status" } });
        this.body = host.createDiv({ cls: "hoard-watchlist__body hoard-fill-column" });
        this.unsubscribe = [
            entries.onChange(() => {
                this.pruneSelection();
                this.render();
            }),
            settings.onChange(() => this.render()),
            // new names only matter to a search
            credits.onChange(() => {
                if (this.state.query.trim()) this.render();
            }),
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
        this.popover?.close();
        this.popover = null;
        this.toolbar.destroy();
        for (const off of this.unsubscribe.splice(0)) off();
        this.dropView();
        this.host.empty();
        this.host.removeClass("hoard-watchlist");
    }

    /** Applies and keeps a change of the stored state, then redraws toolbar and view. */
    private change(part: Partial<StoredListState>): void {
        if (this.destroyed) return;
        Object.assign(this.state, part);
        this.store.save(part).catch((error: unknown) => console.error("[Hoard] could not save the list state", error));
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
        const pruned = pruneSelection(selected, new Set(this.entries.list().map((e) => e.id)));
        if (pruned.size === selected.size) return;
        this.state.selected = pruned;
        this.toolbar.update();
    }

    /** Delete empties the selection and keeps the mode; Status keeps the selection. */
    private runBulk(action: "delete" | WatchStatus): void {
        const ids = [...this.state.selected];
        const run =
            action === "delete"
                ? deleteSelected(ids, hiddenSelected(this.state.selected, this.visibleIds), this.bulk).then((deleted) => {
                      if (deleted) this.select(new Set());
                  })
                : setStatusSelected(ids, action, this.bulk);
        run.catch((error: unknown) => console.error("[Hoard] could not change the selected titles", error));
    }

    private render(): void {
        if (this.destroyed) return;
        const settings = this.settings.get();
        const today = toIsoDate(new Date());
        const all = this.entries.list();
        const { filters, query, sort, layout } = this.state;
        const matched = matchedIds(all, query, (e) => this.credits.of(e));
        const visible = visibleEntries(all, filters, matched, today);
        this.visibleIds = visible.map((e) => e.id);
        this.showHidden();
        const compare = withTitleTie(entryComparator(sort, { priorities: settings.priorities.map((p) => p.name), today }));
        const selection = this.selection();
        if (this.state.view === "list") {
            this.listView().show({ rows: visible.sort(compare).map((e) => toRowModel(e, settings, today)), selection });
            return;
        }
        const narrowed = matched !== null || hasActiveFilter(filters);
        const sections = buildShelves(WATCH_SHELVES, all, new Set(visible.map((e) => e.id)), layout, compare, today, narrowed);
        this.cardsView().show({ sections, count: visible.length, settings, today, selection });
    }

    /** Says how many selected titles the search or filter hides, as the selection, search or filter change. */
    private showHidden(): void {
        const hidden = this.state.selecting ? hiddenSelected(this.state.selected, this.visibleIds) : 0;
        this.hiddenLine.setText(hidden > 0 ? t("list.select.hidden", { count: hidden }) : "");
    }

    private cardsView(): CardsView {
        if (this.cards) return this.cards;
        this.dropView();
        this.cards = new CardsView(this.body, this.isPhone, this.openers, this.sources, () => this.openShelfCustomize());
        return this.cards;
    }

    private listView(): ListView {
        if (this.list) return this.list;
        this.dropView();
        this.list = new ListView(this.body, this.isPhone, (id) => this.openers.openDetail(id));
        return this.list;
    }

    private dropView(): void {
        this.cards?.destroy();
        this.list?.destroy();
        this.cards = null;
        this.list = null;
    }

    /** Every change in the dialog applies and is kept at once; the view redraws behind it. */
    private openShelfCustomize(): void {
        const setLayout = (layout: ShelfLayoutEntry[]): void => this.change({ layout });
        this.openers.openShelfCustomize({
            title: t("list.rows.customize"),
            hint: t("list.rows.hint"),
            moveUp: t("list.rows.moveUp"),
            moveDown: t("list.rows.moveDown"),
            rows: () => this.state.layout.map((e) => ({ id: e.id, label: shelfLabel(e.id), enabled: e.enabled })),
            onToggle: (id, on) => setLayout(toggleShelf(this.state.layout, id, on, SHELF_REGISTRY)),
            onMove: (id, by) => setLayout(moveShelf(this.state.layout, id, by)),
        });
    }

    private toolbarHost(): ToolbarHost {
        const copy = (f: ListFilters): ListFilters => structuredClone(f);
        return {
            phone: this.isPhone(),
            state: () => this.state,
            onQuery: (query) => {
                this.state.query = query;
                this.render();
            },
            onHelp: () => this.openers.openSearchHelp(searchHelpTexts(), searchHelpFields((e) => this.credits.of(e))),
            onAdd: () => this.openers.openAdd(),
            onToggleExpanded: (expanded) => {
                this.state.toolbarExpanded = expanded;
            },
            onApplyPreset: () => {
                if (this.state.preset) this.change({ filters: copy(this.state.preset) });
            },
            onClearFilters: () => this.change({ filters: copy(NO_FILTERS) }),
            openFilters: (anchor) => {
                this.popover = openWatchlistFilters(anchor, {
                    entries: this.entries.list(),
                    settings: this.settings.get(),
                    filters: this.state.filters,
                    hasPreset: this.state.preset !== null,
                    onApply: (filters) => this.change({ filters }),
                    onSavePreset: (preset) => this.change({ preset }),
                    onDeletePreset: () => this.change({ preset: null }),
                });
            },
            openSort: (anchor) => {
                this.popover = openWatchlistSort(anchor, this.state.sort, (sort: SortChoice) => this.change({ sort }));
            },
            openView: (anchor) => openViewMenu(anchor, this.state.view, (view) => this.change({ view })),
            onToggleSelecting: () => this.toggleSelecting(),
            onSelectAll: () => this.select(new Set(this.state.selected.size > 0 ? [] : this.visibleIds)),
            onDeleteSelected: () => this.runBulk("delete"),
            onStatusSelected: (status) => this.runBulk(status),
        };
    }
}
