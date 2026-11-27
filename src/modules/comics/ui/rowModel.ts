// Turns a comic into the row of the list view, and draws its cells.

import { type CellBadge, renderBadgeCell, renderRatingCell, renderTextCell, renderTitleCell } from "../../../design-system/ListView";
import type { RowColumn } from "../../../design-system/RowTable";
import { ratingTierColor } from "../../../shared/domain/color";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { type ComicCardColors, comicStatusOf, progressText } from "./cardModel";

export interface ComicRow {
    id: string;
    title: string;
    /** `Ch. r/t` and the like. */
    progressText: string;
    /** 0..100; undefined = no bar. */
    progress?: number;
    author: string;
    rating?: { value: number; color: string };
    status?: CellBadge;
}

/** The row of one comic; the progress as on its card. */
export function toComicRow(e: ComicEntry, card: { progress?: number }, authorOf: (e: ComicEntry) => readonly string[], colors: ComicCardColors["status"], tiers: readonly { color: string }[], today: string): ComicRow {
    const status = comicStatusOf(e, colors);
    return {
        id: e.id,
        title: e.name,
        progressText: progressText(e, today),
        progress: card.progress,
        author: authorOf(e).join(", "),
        rating: e.rating > 0 ? { value: e.rating, color: ratingTierColor(e.rating, tiers) } : undefined,
        status: status && { ...status, colored: true },
    };
}

/** Title and status always; author and rating give way in a narrow table and on the phone. */
export function comicColumns(phone: boolean): RowColumn[] {
    const all: RowColumn[] = [
        { id: "title", label: t("comics.columns.title"), width: "minmax(0, 1fr)" },
        { id: "author", label: t("comics.columns.author"), width: "160px", hideWhenNarrow: true },
        { id: "rating", label: t("comics.columns.rating"), width: "72px", hideWhenNarrow: true },
        { id: "status", label: t("comics.columns.status"), width: "120px" },
    ];
    return phone ? all.filter((c) => !c.hideWhenNarrow) : all;
}

const CELLS: Record<string, (row: ComicRow, cell: HTMLElement) => void> = {
    title: (row, cell) => renderTitleCell(cell, row.title, [{ text: row.progressText, kind: "note" }], row.progress),
    author: (row, cell) => renderTextCell(cell, row.author),
    rating: (row, cell) => renderRatingCell(cell, row.rating),
    status: (row, cell) => renderBadgeCell(cell, row.status),
};

export function renderComicCell(row: ComicRow, column: RowColumn, cell: HTMLElement): void {
    CELLS[column.id]?.(row, cell);
}
