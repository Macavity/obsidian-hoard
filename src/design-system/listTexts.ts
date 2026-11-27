// The texts of a list tab, all already translated: the tab knows no owner and no translation key.

import type { BulkResult } from "../shared/services/bulkActions";
import type { FilterPanelTexts } from "./FilterPanel";
import type { SortPopoverTexts } from "./SortPopover";

/** The texts every list shares: toolbar, selection, popovers, counts and the results of a bulk run. */
export interface ListChromeTexts {
    searchClear: string;
    searchHelp: string;
    showActions: string;
    showSearch: string;
    savedFilter: string;
    filters: string;
    filtersActive: string;
    clearFilters: string;
    clearFiltersTip: string;
    sort: string;
    sortPopover: SortPopoverTexts;
    filterPanel: FilterPanelTexts;
    view: string;
    viewCards: string;
    viewList: string;
    select: string;
    cancel: string;
    selectAll: string;
    selectNone: string;
    selectAllIn(label: string): string;
    deleteSelected: string;
    statusPlaceholder: string;
    moreActions: string;
    rowsCustomize: string;
    moveUp: string;
    moveDown: string;
    count(count: number): string;
    hiddenSelected(count: number): string;
    /** The notice after a bulk delete. */
    removed(result: BulkResult): string;
    /** The notice after a bulk status change; `status` is the label. */
    statusSet(status: string, result: BulkResult): string;
}

/** The chrome plus what each owner words its own way. */
export interface ListTabTexts extends ListChromeTexts {
    /** The label of "+". */
    add: string;
    /** The card view's hint when nothing is shown. */
    empty: string;
    /** The list view's hint when no row is shown. */
    emptyList: string;
    searchPlaceholder: string;
    /** The hint of the rows dialog. */
    rowsHint: string;
    shelf(id: string): string;
    /** The hint of an empty shelf. */
    shelfEmpty(id: string): string;
    /** The header of one bucket of grouping `shelfId`. */
    bucket(shelfId: string, key: string): string;
}
