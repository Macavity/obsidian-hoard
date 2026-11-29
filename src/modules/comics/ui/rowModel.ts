// Turns a comic into the row of the list view; the cells are the design system's reading rows.

import { type ReadingRow, readingColumns, readingRow } from "../../../design-system/ReadingRows";
import type { RowColumn } from "../../../design-system/RowTable";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { type ComicCardColors, comicStatusOf, progressText } from "./cardModel";

/** The row of one comic; the progress as on its card. */
export function toComicRow(e: ComicEntry, card: { progress?: number }, authorOf: (e: ComicEntry) => readonly string[], colors: ComicCardColors["status"], tiers: readonly { color: string }[], today: string): ReadingRow {
    return readingRow(e, { progressText: progressText(e, today), progress: card.progress, authors: authorOf(e), status: comicStatusOf(e, colors), tiers });
}

export function comicColumns(phone: boolean): RowColumn[] {
    return readingColumns(phone, { title: t("comics.columns.title"), author: t("comics.columns.author"), rating: t("comics.columns.rating"), status: t("comics.columns.status") });
}
