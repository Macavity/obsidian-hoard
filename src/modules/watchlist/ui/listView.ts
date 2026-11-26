// The list view: the count line over a windowed table; a row click opens the detail view.

import { type RowColumn, RowTable, type RowTableOptions } from "../../../design-system/RowTable";
import { t } from "../../../shared/i18n";
import { type CountLine, renderCountLine } from "./countLine";
import { renderRowCell } from "./rowCells";
import type { RowModel } from "./rowModel";
import type { SelectionHooks } from "./tabTypes";

const ROW_HEIGHT = 56;

export interface ListInput {
    /** The visible titles in list order. */
    rows: readonly RowModel[];
    selection: SelectionHooks;
}

/** Title and status always; the rest give way in a narrow table and on the phone. */
function columns(phone: boolean): RowColumn[] {
    const all: RowColumn[] = [
        { id: "title", label: t("list.columns.title"), width: "minmax(0, 1fr)" },
        { id: "priority", label: t("list.columns.priority"), width: "96px", hideWhenNarrow: true },
        { id: "started", label: t("list.columns.started"), width: "96px", hideWhenNarrow: true },
        { id: "rating", label: t("list.columns.rating"), width: "72px", hideWhenNarrow: true },
        { id: "status", label: t("list.columns.status"), width: "120px" },
    ];
    return phone ? all.filter((c) => !c.hideWhenNarrow) : all;
}

export class ListView {
    private readonly root: HTMLElement;
    private readonly count: CountLine;
    private readonly table: RowTable<RowModel>;
    /** Read by the table's callbacks, so a new selection needs no new options unless the mode flips. */
    private selection: SelectionHooks | null = null;

    constructor(
        parent: HTMLElement,
        private readonly isPhone: () => boolean,
        private readonly openDetail: (id: string) => void,
    ) {
        this.root = parent.createDiv({ cls: "hoard-watchlist__list hoard-fill-column" });
        this.count = renderCountLine(this.root);
        this.table = new RowTable<RowModel>(this.root.createDiv({ cls: "hoard-watchlist__table" }), this.options(false));
    }

    show(input: ListInput): void {
        this.count.set(input.rows.length);
        const flipped = input.selection.selecting !== (this.selection?.selecting ?? false);
        this.selection = input.selection;
        if (flipped) this.table.setOptions(this.options(input.selection.selecting));
        this.table.setRows(input.rows);
    }

    destroy(): void {
        this.table.destroy();
        this.root.remove();
    }

    private options(selecting: boolean): RowTableOptions<RowModel> {
        return {
            columns: columns(this.isPhone()),
            rowHeight: ROW_HEIGHT,
            selecting,
            isSelected: (id) => this.selection?.selected.has(id) ?? false,
            renderCell: renderRowCell,
            onRowClick: (id) => {
                if (this.selection?.selecting) this.selection.onToggle(id);
                else this.openDetail(id);
            },
            emptyText: t("list.emptyList"),
        };
    }
}
