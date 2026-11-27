// The progress line of the comics' detail view: "Ch. 3/120 · 3%" over a bar; no bar while the total is unknown.

import { renderDetailBar } from "../../../design-system/DetailBar";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { progressPercent, totalCount } from "../domain/progress";
import { progressText } from "./cardModel";

/** Redraws the progress of `entry` into `host`. */
export function paintStats(host: HTMLElement, entry: ComicEntry, today: string): void {
    host.empty();
    if (totalCount(entry, today) === 0) {
        host.createDiv({ cls: "hoard-detail__stat-line", text: progressText(entry, today) });
        return;
    }
    const percent = progressPercent(entry, today);
    host.createDiv({ cls: "hoard-detail__stat-line", text: `${progressText(entry, today)} · ${t("comics.detail.stat.percent", { percent })}` });
    renderDetailBar(host, percent);
}
