// The rows of a reading owner's list view (comics, books): title with the progress line, author, rating and status.
// Knows no Type: the owner hands in the progress text, the authors shown, the status badge and the column labels.

import type { EntryBase } from "../shared/domain/entry";
import { ratingTierColor } from "../shared/domain/color";
import { type CellBadge, renderBadgeCell, renderRatingCell, renderTextCell, renderTitleCell } from "./ListView";
import type { RowColumn } from "./RowTable";

export interface ReadingRow {
    id: string;
    title: string;
    /** `Ch. r/t`, `p. r/t` and the like. */
    progressText: string;
    /** 0..100; undefined = no bar. */
    progress?: number;
    author: string;
    rating?: { value: number; color: string };
    status?: CellBadge;
}

/** What the row shows beside the entry's own name and rating. */
export interface ReadingRowParts {
    progressText: string;
    /** As on the entry's card. */
    progress?: number;
    authors: readonly string[];
    /** The status badge in its colour; none for a status the owner does not know. */
    status?: { text: string; color: string };
    tiers: readonly { color: string }[];
}

/** The row of `e`. */
export function readingRow(e: EntryBase, parts: ReadingRowParts): ReadingRow {
    return {
        id: e.id,
        title: e.name,
        progressText: parts.progressText,
        progress: parts.progress,
        author: parts.authors.join(", "),
        rating: e.rating > 0 ? { value: e.rating, color: ratingTierColor(e.rating, parts.tiers) } : undefined,
        status: parts.status && { ...parts.status, colored: true },
    };
}

/** Title and status always; author and rating give way in a narrow table and on the phone. */
export function readingColumns(phone: boolean, labels: { title: string; author: string; rating: string; status: string }): RowColumn[] {
    const all: RowColumn[] = [
        { id: "title", label: labels.title, width: "minmax(0, 1fr)" },
        { id: "author", label: labels.author, width: "160px", hideWhenNarrow: true },
        { id: "rating", label: labels.rating, width: "72px", hideWhenNarrow: true },
        { id: "status", label: labels.status, width: "120px" },
    ];
    return phone ? all.filter((c) => !c.hideWhenNarrow) : all;
}

const CELLS: Record<string, (row: ReadingRow, cell: HTMLElement) => void> = {
    title: (row, cell) => renderTitleCell(cell, row.title, [{ text: row.progressText, kind: "note" }], row.progress),
    author: (row, cell) => renderTextCell(cell, row.author),
    rating: (row, cell) => renderRatingCell(cell, row.rating),
    status: (row, cell) => renderBadgeCell(cell, row.status),
};

export function renderReadingCell(row: ReadingRow, column: RowColumn, cell: HTMLElement): void {
    CELLS[column.id]?.(row, cell);
}
