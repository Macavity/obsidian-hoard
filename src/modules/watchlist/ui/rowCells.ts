// The cells of a list row, one function per column.

import type { RowColumn } from "../../../design-system/RowTable";
import { renderTypeBadge } from "../../../design-system/TypeBadge";
import { t } from "../../../shared/i18n";
import type { RowModel } from "./rowModel";

const NONE = "—";

/** Title, then type badge, year and "Recently arrived", then the progress bar. */
function titleCell(row: RowModel, cell: HTMLElement): void {
    cell.createDiv({ cls: "hoard-watchlist__row-title", text: row.title });
    const badges = cell.createDiv({ cls: "hoard-watchlist__row-badges" });
    badges.appendChild(renderTypeBadge(row.badge.text, row.badge.color, row.badge.colored));
    if (row.year) badges.createSpan({ cls: "hoard-watchlist__row-year", text: row.year });
    if (row.recentlyArrived) badges.createSpan({ cls: "hoard-watchlist__row-arrived", text: `· ${t("list.filter.recentlyArrived")}` });
    if (row.progress === undefined) return;
    const bar = cell.createDiv({ cls: "hoard-watchlist__row-progress" });
    bar.createDiv({ cls: "hoard-watchlist__row-progress-fill" }).setCssProps({ "--hoard-watchlist-row-progress": `${row.progress}%` });
}

const CELLS: Record<string, (row: RowModel, cell: HTMLElement) => void> = {
    title: titleCell,
    priority: (row, cell) => {
        if (row.priority) cell.appendChild(renderTypeBadge(row.priority.text, row.priority.color, true));
    },
    started: (row, cell) => {
        cell.setText(row.started || NONE);
    },
    rating: (row, cell) => {
        if (!row.rating) {
            cell.setText(NONE);
            return;
        }
        const el = cell.createSpan({ cls: "hoard-watchlist__row-rating", text: `★ ${row.rating.value}/5` });
        el.setCssProps({ "--hoard-watchlist-row-rating": row.rating.color });
    },
    status: (row, cell) => {
        if (row.status) cell.appendChild(renderTypeBadge(row.status.text, row.status.color, row.status.colored));
    },
};

export function renderRowCell(row: RowModel, column: RowColumn, cell: HTMLElement): void {
    CELLS[column.id]?.(row, cell);
}
