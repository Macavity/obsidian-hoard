// The cells of a list row, one function per column.

import { type CellBadge, type CellText, renderBadgeCell, renderRatingCell, renderTextCell, renderTitleCell } from "../../../design-system/ListView";
import type { RowColumn } from "../../../design-system/RowTable";
import { t } from "../../../shared/i18n";
import type { RowModel } from "./rowModel";

/** Title, then type badge, year and "Recently arrived", then the progress bar. */
function titleCell(row: RowModel, cell: HTMLElement): void {
    const line: (CellBadge | CellText)[] = [row.badge];
    if (row.year) line.push({ text: row.year, kind: "year" });
    if (row.recentlyArrived) line.push({ text: `· ${t("list.filter.recentlyArrived")}`, kind: "arrived" });
    renderTitleCell(cell, row.title, line, row.progress);
}

const CELLS: Record<string, (row: RowModel, cell: HTMLElement) => void> = {
    title: titleCell,
    priority: (row, cell) => renderBadgeCell(cell, row.priority && { ...row.priority, colored: true }),
    started: (row, cell) => renderTextCell(cell, row.started),
    rating: (row, cell) => renderRatingCell(cell, row.rating),
    status: (row, cell) => renderBadgeCell(cell, row.status),
};

export function renderRowCell(row: RowModel, column: RowColumn, cell: HTMLElement): void {
    CELLS[column.id]?.(row, cell);
}
