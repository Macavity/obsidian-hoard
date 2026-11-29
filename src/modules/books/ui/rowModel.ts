// Turns a book into the row of the list view, and draws its cells.

import { type CellBadge, renderBadgeCell, renderRatingCell, renderTextCell, renderTitleCell } from "../../../design-system/ListView";
import type { RowColumn } from "../../../design-system/RowTable";
import { ratingTierColor } from "../../../shared/domain/color";
import { t } from "../../../shared/i18n";
import type { BookEntry } from "../domain/model";
import { type BookCardColors, bookStatusOf, progressText } from "./cardModel";

export interface BookRow {
    id: string;
    title: string;
    /** `p. r/t` and the like. */
    progressText: string;
    /** 0..100; undefined = no bar. */
    progress?: number;
    author: string;
    rating?: { value: number; color: string };
    status?: CellBadge;
}

/** The row of one book; the progress as on its card. */
export function toBookRow(e: BookEntry, card: { progress?: number }, authorOf: (e: BookEntry) => readonly string[], colors: BookCardColors["status"], tiers: readonly { color: string }[]): BookRow {
    const status = bookStatusOf(e, colors);
    return {
        id: e.id,
        title: e.name,
        progressText: progressText(e),
        progress: card.progress,
        author: authorOf(e).join(", "),
        rating: e.rating > 0 ? { value: e.rating, color: ratingTierColor(e.rating, tiers) } : undefined,
        status: status && { ...status, colored: true },
    };
}

/** Title and status always; author and rating give way in a narrow table and on the phone. */
export function bookColumns(phone: boolean): RowColumn[] {
    const all: RowColumn[] = [
        { id: "title", label: t("books.columns.title"), width: "minmax(0, 1fr)" },
        { id: "author", label: t("books.columns.author"), width: "160px", hideWhenNarrow: true },
        { id: "rating", label: t("books.columns.rating"), width: "72px", hideWhenNarrow: true },
        { id: "status", label: t("books.columns.status"), width: "120px" },
    ];
    return phone ? all.filter((c) => !c.hideWhenNarrow) : all;
}

const CELLS: Record<string, (row: BookRow, cell: HTMLElement) => void> = {
    title: (row, cell) => renderTitleCell(cell, row.title, [{ text: row.progressText, kind: "note" }], row.progress),
    author: (row, cell) => renderTextCell(cell, row.author),
    rating: (row, cell) => renderRatingCell(cell, row.rating),
    status: (row, cell) => renderBadgeCell(cell, row.status),
};

export function renderBookCell(row: BookRow, column: RowColumn, cell: HTMLElement): void {
    CELLS[column.id]?.(row, cell);
}
