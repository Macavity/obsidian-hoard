// ListView: a list tab's list view: the count line over a windowed table; a row click opens the entry. The rows
// and their cells come from the owner; the cell helpers below draw the parts that every list shares.

import { type CountLine, renderCountLine } from "./CountLine";
import { type RowColumn, RowTable, type RowTableOptions } from "./RowTable";
import type { SelectionHooks } from "./selection";
import { renderTypeBadge } from "./TypeBadge";

const ROW_HEIGHT = 56;
const NONE = "—";

/** How an owner's entries become rows. */
export interface RowsSpec<E, R extends { id: string }> {
    model(e: E, today: string): R;
    /** The columns; on the phone only those that do not give way. */
    columns(phone: boolean): readonly RowColumn[];
    renderCell(row: R, column: RowColumn, cell: HTMLElement): void;
}

export interface ListInput<R> {
    /** The visible titles in list order. */
    rows: readonly R[];
    selection: SelectionHooks;
}

/** A coloured badge, e.g. a status. */
export interface CellBadge {
    text: string;
    color: string;
    colored: boolean;
}

/** A muted text of the title cell's second line: a year, "Recently arrived", or any other note. */
export interface CellText {
    text: string;
    kind: "year" | "arrived" | "note";
}

// spelled out so the dead-CSS check finds each class as a literal
const TEXT_CLASS: Record<CellText["kind"], string> = {
    year: "hoard-list__row-year",
    arrived: "hoard-list__row-arrived",
    note: "hoard-list__row-note",
};

/** The title cell: the title, a muted line of badges and texts, then the progress bar (0..100) when there is one. */
export function renderTitleCell(cell: HTMLElement, title: string, line: readonly (CellBadge | CellText)[], progress: number | undefined): void {
    cell.createDiv({ cls: "hoard-list__row-title", text: title });
    const badges = cell.createDiv({ cls: "hoard-list__row-badges" });
    for (const part of line) {
        if ("kind" in part) badges.createSpan({ cls: TEXT_CLASS[part.kind], text: part.text });
        else badges.appendChild(renderTypeBadge(part.text, part.color, part.colored));
    }
    if (progress === undefined) return;
    const bar = cell.createDiv({ cls: "hoard-list__row-progress" });
    bar.createDiv({ cls: "hoard-list__row-progress-fill" }).setCssProps({ "--hoard-list-row-progress": `${progress}%` });
}

/** A rating in the colour of its tier, or a dash for none. */
export function renderRatingCell(cell: HTMLElement, rating: { value: number; color: string } | undefined): void {
    if (!rating) {
        cell.setText(NONE);
        return;
    }
    const el = cell.createSpan({ cls: "hoard-list__row-rating", text: `★ ${rating.value}/5` });
    el.setCssProps({ "--hoard-list-row-rating": rating.color });
}

/** A plain text, or a dash for none. */
export function renderTextCell(cell: HTMLElement, text: string): void {
    cell.setText(text || NONE);
}

/** A badge, or nothing. */
export function renderBadgeCell(cell: HTMLElement, badge: CellBadge | undefined): void {
    if (badge) cell.appendChild(renderTypeBadge(badge.text, badge.color, badge.colored));
}

export class ListView<E, R extends { id: string }> {
    private readonly root: HTMLElement;
    private readonly count: CountLine;
    private readonly table: RowTable<R>;
    /** Read by the table's callbacks, so a new selection needs no new options unless the mode flips. */
    private selection: SelectionHooks | null = null;

    constructor(
        parent: HTMLElement,
        private readonly isPhone: () => boolean,
        private readonly spec: RowsSpec<E, R>,
        private readonly texts: { count(count: number): string; emptyList: string },
        private readonly openDetail: (id: string) => void,
    ) {
        this.root = parent.createDiv({ cls: "hoard-list__list hoard-fill-column" });
        this.count = renderCountLine(this.root, (n) => texts.count(n));
        this.table = new RowTable<R>(this.root.createDiv({ cls: "hoard-list__table" }), this.options(false));
    }

    /** The right-hand slot of the count line, for controls the tab adds. */
    get countSlot(): HTMLElement {
        return this.count.slot;
    }

    show(input: ListInput<R>): void {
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

    private options(selecting: boolean): RowTableOptions<R> {
        return {
            columns: this.spec.columns(this.isPhone()),
            rowHeight: ROW_HEIGHT,
            selecting,
            isSelected: (id) => this.selection?.selected.has(id) ?? false,
            renderCell: (row, column, cell) => this.spec.renderCell(row, column, cell),
            onRowClick: (id) => {
                if (this.selection?.selecting) this.selection.onToggle(id);
                else this.openDetail(id);
            },
            emptyText: this.texts.emptyList,
        };
    }
}
