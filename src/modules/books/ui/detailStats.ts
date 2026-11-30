// The progress line of the books' detail view: "p. 30/120 · 25%" over a bar; no bar while the total is unknown.

import { paintDetailStats } from "../../../design-system/DetailBar";
import { t } from "../../../shared/i18n";
import type { BookEntry } from "../domain/model";
import { percentOf } from "../../../shared/domain/progress";
import { bookProgress } from "../domain/progress";
import { progressText } from "./cardModel";

/** Redraws the progress of `entry` into `host`. */
export function paintStats(host: HTMLElement, entry: BookEntry): void {
    const text = progressText(entry);
    if (entry.totalPages <= 0) return paintDetailStats(host, text);
    const percent = percentOf(bookProgress(entry));
    paintDetailStats(host, text, { value: percent, label: t("books.detail.stat.percent", { percent }) });
}
