// Turns a book into the row of the list view; the cells are the design system's reading rows.

import { type ReadingRow, readingColumns, readingRow } from "../../../design-system/ReadingRows";
import type { RowColumn } from "../../../design-system/RowTable";
import { t } from "../../../shared/i18n";
import type { BookEntry } from "../domain/model";
import { type BookCardColors, bookStatusOf, progressText } from "./cardModel";

/** The row of one book; the progress as on its card. */
export function toBookRow(e: BookEntry, card: { progress?: number }, authorOf: (e: BookEntry) => readonly string[], colors: BookCardColors["status"], tiers: readonly { color: string }[]): ReadingRow {
    return readingRow(e, { progressText: progressText(e), progress: card.progress, authors: authorOf(e), status: bookStatusOf(e, colors), tiers });
}

export function bookColumns(phone: boolean): RowColumn[] {
    return readingColumns(phone, { title: t("books.columns.title"), author: t("books.columns.author"), rating: t("books.columns.rating"), status: t("books.columns.status") });
}
