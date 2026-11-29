// The progress line of the books' detail view: "p. 30/120 · 25%" over a bar; no bar while the total is unknown.

import { renderDetailBar } from "../../../design-system/DetailBar";
import { t } from "../../../shared/i18n";
import type { BookEntry } from "../domain/model";
import { progressPercent } from "../domain/progress";

/** "p. 30/120", or "p. 30" while the total is unknown. */
function pagesText(e: BookEntry): string {
    return e.totalPages > 0 ? t("books.card.pages", { read: e.pagesRead, total: e.totalPages }) : t("books.card.pagesRead", { read: e.pagesRead });
}

/** Redraws the progress of `entry` into `host`. */
export function paintStats(host: HTMLElement, entry: BookEntry): void {
    host.empty();
    if (entry.totalPages <= 0) {
        host.createDiv({ cls: "hoard-detail__stat-line", text: pagesText(entry) });
        return;
    }
    const percent = progressPercent(entry);
    host.createDiv({ cls: "hoard-detail__stat-line", text: `${pagesText(entry)} · ${t("books.detail.stat.percent", { percent })}` });
    renderDetailBar(host, percent);
}
