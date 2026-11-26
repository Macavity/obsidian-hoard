// RowTable: a generic table with fixed-height rows that keeps only the visible rows (plus overscan) in the
// document. It scrolls at `scroller` (default: the mount); the window maths lives in rowWindow.ts. The table
// knows nothing about the content: `renderCell` fills every cell.

import { rowOffsets, visibleRowRange, windowDelta } from "./rowWindow";

const OVERSCAN_ROWS = 4;
const SELECT_COLUMN_WIDTH = "24px";

export interface RowColumn {
    id: string;
    label: string;
    /** A CSS grid track, e.g. "1fr" or "56px". */
    width: string;
    /** Hidden while the table is narrower than 556px. */
    hideWhenNarrow?: boolean;
}

export interface RowTableOptions<R extends { id: string }> {
    columns: readonly RowColumn[];
    rowHeight: number;
    /** Prepends a checkbox column, checked from `isSelected`. */
    selecting: boolean;
    isSelected(id: string): boolean;
    renderCell(row: R, column: RowColumn, cell: HTMLElement): void;
    /** A click on a row or its checkbox. */
    onRowClick(id: string): void;
    emptyText: string;
}

export class RowTable<R extends { id: string }> {
    private readonly table: HTMLElement;
    private readonly header: HTMLElement;
    private readonly body: HTMLElement;
    private readonly resizeObserver: ResizeObserver;
    private readonly onScroll = (): void => this.update();
    private readonly scroller: HTMLElement;
    private readonly rendered = new Map<number, HTMLElement>();
    private rows: readonly R[] = [];
    /** The body's last CSS props, so a scroll that keeps them writes nothing. */
    private bodyProps = "";
    private opts: RowTableOptions<R>;

    constructor(mount: HTMLElement, opts: RowTableOptions<R>, scroller?: HTMLElement) {
        this.opts = opts;
        this.scroller = scroller ?? mount;
        this.table = mount.createDiv({ cls: "hoard-row-table" });
        this.header = this.table.createDiv({ cls: "hoard-row-table__header" });
        this.body = this.table.createDiv({ cls: "hoard-row-table__body" });
        this.scroller.addEventListener("scroll", this.onScroll, { passive: true });
        this.resizeObserver = new ResizeObserver(() => this.update());
        this.resizeObserver.observe(this.scroller);
        this.redraw();
    }

    /** Shows `rows`, rebuilding the visible ones; the scroll position stays. */
    setRows(rows: readonly R[]): void {
        this.rows = rows;
        this.redraw();
    }

    /** Applies new columns, sizes or callbacks in place; the scroll position stays. */
    setOptions(opts: RowTableOptions<R>): void {
        this.opts = opts;
        this.redraw();
    }

    destroy(): void {
        this.scroller.removeEventListener("scroll", this.onScroll);
        this.resizeObserver.disconnect();
        this.rendered.clear();
        this.table.remove();
    }

    private redraw(): void {
        const scrollTop = this.scroller.scrollTop;
        this.renderHeader();
        this.body.empty();
        this.rendered.clear();
        this.update();
        this.scroller.scrollTop = scrollTop;
    }

    private visibleColumns(narrow: boolean): RowColumn[] {
        return this.opts.columns.filter((c) => !(narrow && c.hideWhenNarrow));
    }

    private template(narrow: boolean): string {
        const tracks = this.visibleColumns(narrow).map((c) => c.width);
        if (this.opts.selecting) tracks.unshift(SELECT_COLUMN_WIDTH);
        return tracks.join(" ");
    }

    private renderHeader(): void {
        this.header.empty();
        this.table.setCssProps({
            "--hoard-row-table-columns": this.template(false),
            "--hoard-row-table-columns-narrow": this.template(true),
            "--hoard-row-table-row-height": `${this.opts.rowHeight}px`,
        });
        if (this.opts.selecting) this.header.createDiv({ cls: "hoard-row-table__select" });
        for (const column of this.opts.columns) {
            const cell = this.header.createDiv({ cls: "hoard-row-table__head-cell hoard-ellipsis", text: column.label });
            if (column.hideWhenNarrow) cell.dataset["narrowHide"] = "";
        }
    }

    /** Top of the body inside the scroller's scrolled content. */
    private bodyOffset(): number {
        const bodyTop = this.body.getBoundingClientRect().top;
        return bodyTop - this.scroller.getBoundingClientRect().top + this.scroller.scrollTop;
    }

    private update(): void {
        const count = this.rows.length;
        this.syncEmpty(count);
        const heights = new Array<number>(count).fill(this.opts.rowHeight);
        const { offsets, total } = rowOffsets(heights, 0);
        const top = this.scroller.scrollTop - this.bodyOffset();
        const bottom = top + this.scroller.clientHeight;
        const range = count === 0 ? null : visibleRowRange(offsets, heights, top, bottom, this.opts.rowHeight);
        const first = range ? Math.max(0, range.start - OVERSCAN_ROWS) : 0;
        const last = range ? Math.min(count - 1, range.end + OVERSCAN_ROWS) : -1;
        this.setBodyProps(`${total}px`, `${offsets[first] ?? 0}px`);
        this.applyWindow(first, last);
    }

    private setBodyProps(height: string, offset: string): void {
        const props = `${height} ${offset}`;
        if (props === this.bodyProps) return;
        this.bodyProps = props;
        this.body.setCssProps({ "--hoard-row-table-height": height, "--hoard-row-table-offset": offset });
    }

    /** Removes the rows that left and inserts the new ones at their place; kept rows are not touched. */
    private applyWindow(first: number, last: number): void {
        const { remove, add } = windowDelta(this.rendered.keys(), first, last);
        for (const index of remove) {
            this.rendered.get(index)?.remove();
            this.rendered.delete(index);
        }
        const kept = [...this.rendered.keys()].sort((a, b) => a - b);
        // `add` ascends: rows before the kept ones go before the first of them, the rest at the end
        for (const index of add) {
            const next = kept.find((k) => k > index);
            const el = this.renderRow(index);
            this.body.insertBefore(el, next === undefined ? null : (this.rendered.get(next) ?? null));
            this.rendered.set(index, el);
        }
    }

    private syncEmpty(count: number): void {
        const existing = this.table.querySelector(".hoard-row-table__empty");
        if (count > 0) {
            existing?.remove();
        } else if (!existing) {
            this.table.createDiv({ cls: "hoard-row-table__empty" });
        }
        const empty = this.table.querySelector(".hoard-row-table__empty");
        if (empty && empty.textContent !== this.opts.emptyText) empty.textContent = this.opts.emptyText;
    }

    private renderRow(index: number): HTMLElement {
        const row = this.rows[index] as R;
        const el = createDiv({ cls: "hoard-row" });
        el.dataset["rowId"] = row.id;
        if (this.opts.selecting) {
            const cell = el.createDiv({ cls: "hoard-row-table__select" });
            const box = cell.createEl("input", { attr: { type: "checkbox" } });
            box.checked = this.opts.isSelected(row.id);
        }
        for (const column of this.opts.columns) {
            const cell = el.createDiv({ cls: `hoard-row-table__cell hoard-row-table__cell--${column.id} hoard-ellipsis` });
            if (column.hideWhenNarrow) cell.dataset["narrowHide"] = "";
            this.opts.renderCell(row, column, cell);
        }
        el.addEventListener("click", () => this.opts.onRowClick(row.id));
        return el;
    }
}
