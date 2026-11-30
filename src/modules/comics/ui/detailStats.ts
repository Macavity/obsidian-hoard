// The progress line of the comics' detail view: "Ch. 3/120 · 3%" over a bar; no bar while the total is unknown.

import { paintDetailStats } from "../../../design-system/DetailBar";
import { t } from "../../../shared/i18n";
import type { ComicEntry } from "../domain/model";
import { percentOf } from "../../../shared/domain/progress";
import { comicProgress, totalCount } from "../domain/progress";
import { progressText } from "./cardModel";

/** Redraws the progress of `entry` into `host`. */
export function paintStats(host: HTMLElement, entry: ComicEntry, today: string): void {
    const text = progressText(entry, today);
    if (totalCount(entry, today) === 0) return paintDetailStats(host, text);
    const percent = percentOf(comicProgress(entry, today));
    paintDetailStats(host, text, { value: percent, label: t("comics.detail.stat.percent", { percent }) });
}
